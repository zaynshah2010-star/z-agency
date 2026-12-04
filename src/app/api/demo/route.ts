import { NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validateDemoRequest } from "@/lib/validation/demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** "Book a demo" form and the WhatsApp/phone waitlists: saves the request for Super Admin to follow up. */
export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  if (raw.length > 4_000) return reply(413, { error: "That's a bit long. Please shorten your message." });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid request." });
  }
  const parsed = validateDemoRequest(body);
  if (!parsed.ok) return reply(parsed.status, { error: parsed.error });
  const d = parsed.value;

  // Bots fill every field, including the hidden one. Accept quietly, save nothing.
  if (d.honeypot) return reply(200, { ok: true });

  const db = getSupabaseAdmin();
  if (!db) return reply(503, { error: "Demo booking isn't available right now. Please try again later." });

  if (!(await rateLimit(`demo:${clientKey(request)}`, 3, 600, db))) {
    return reply(429, { error: "You've already sent a few requests. Please wait a few minutes." });
  }

  const { error } = await db.from("demo_requests").insert({
    name: d.name,
    shop_name: d.shopName,
    email: d.email,
    phone: d.phone,
    package: d.package,
    message: d.message,
    request_type: d.type,
  });
  if (error) {
    console.error("[demo] could not save request", error.message);
    return reply(503, { error: "We couldn't send your request just now. Please try again in a minute." });
  }
  return reply(200, { ok: true });
}
