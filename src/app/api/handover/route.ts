import { NextResponse } from "next/server";
import { loadEntitlement } from "@/lib/billing/entitlement";
import { LIMITS } from "@/lib/config";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validateContactRequest } from "@/lib/validation/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** A customer leaves their name and phone/email on an escalated conversation. */
export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  if (raw.length > 2_000) return fail(413, "Request too large.");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid request.");
  }
  const parsed = validateContactRequest(body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const { slug, conversationId, name, contact } = parsed.value;

  const db = getSupabaseAdmin();
  if (!db) return fail(503, "This assistant isn't set up yet.");

  const { limit, windowSeconds } = LIMITS.contactRateLimit;
  if (!(await rateLimit(`contact:${clientKey(request)}`, limit, windowSeconds, db))) {
    return fail(429, "Too many attempts. Please wait a few minutes.");
  }

  try {
    const { data: business, error: bErr } = await db.from("businesses").select("id").eq("slug", slug).eq("suspended", false).maybeSingle();
    if (bErr) throw bErr;
    if (!business) return fail(404, "Unknown shop.");
    const businessId = (business as { id: string }).id;

    // Human handover is part of Growth and Complete.
    if (!(await loadEntitlement(db, businessId)).limits.humanHandover) return fail(403, "This shop takes messages by phone or email.");

    // The conversation must belong to this shop.
    const { data: convo, error: cErr } = await db
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("business_id", businessId)
      .maybeSingle();
    if (cErr) throw cErr;
    if (!convo) return fail(404, "Conversation not found.");

    const [c, h, m] = await Promise.all([
      db.from("conversations").update({ customer_name: name, customer_contact: contact }).eq("id", conversationId).eq("business_id", businessId),
      db
        .from("handover_requests")
        .update({ customer_name: name, customer_contact: contact })
        .eq("conversation_id", conversationId)
        .eq("business_id", businessId)
        .neq("status", "resolved"),
      db.from("messages").insert({
        conversation_id: conversationId,
        business_id: businessId,
        sender: "system",
        message: `Customer left contact details: ${name}, ${contact}`,
      }),
    ]);
    const failed = [c, h, m].find((r) => r.error);
    if (failed?.error) throw failed.error;

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[handover] failed", error instanceof Error ? error.message : error);
    return fail(503, "We couldn't save your details just now. Please try again, or call the shop.");
  }
}
