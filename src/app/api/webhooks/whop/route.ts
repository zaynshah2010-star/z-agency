import { NextResponse } from "next/server";
import { fetchMemberEmail, parseWhopEvent, readWebhookHeaders, verifyWhopSignature } from "@/lib/billing/whop";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256_000;

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Whop → Zagency. Turns a membership starting, renewing, lapsing or being cancelled into the shop's
 * package. Every delivery is signature-checked; anything unsigned is refused before it is read.
 * Whop retries failed deliveries, so a 5xx here is safe: the event will come again.
 */
export async function POST(request: Request) {
  const secret = process.env.WHOP_WEBHOOK_SECRET?.trim();
  if (!secret) {
    console.error("[whop] WHOP_WEBHOOK_SECRET is not set; refusing webhook");
    return reply(503, { error: "Webhook not configured" });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return reply(413, { error: "Too large" });
  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return reply(413, { error: "Too large" });

  const headers = readWebhookHeaders(request.headers);
  const verified = verifyWhopSignature(raw, headers, secret);
  if (!verified.ok) {
    console.warn(`[whop] rejected webhook: ${verified.reason}`);
    return reply(401, { error: "Invalid signature" });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid JSON" });
  }

  const parsed = parseWhopEvent(body, new Date(Number(headers.timestamp) * 1000));
  // Other products on the account (and other event types) are acknowledged and left alone.
  if (parsed.kind === "ignored") return reply(200, { ok: true, ignored: parsed.reason });
  const e = parsed.event;

  const db = getSupabaseAdmin();
  if (!db) {
    console.error("[whop] SUPABASE_SERVICE_ROLE_KEY is not set; cannot record membership");
    return reply(503, { error: "Not configured" });
  }

  let email = e.email;
  const apiKey = process.env.WHOP_API_KEY?.trim();
  if (!email && e.memberId && apiKey) {
    email = await fetchMemberEmail(e.memberId, apiKey).catch(() => null);
  }

  const { data, error } = await db.rpc("record_whop_membership", {
    p_webhook_id: headers.id,
    p_event_type: e.type,
    p_event_at: e.occurredAt.toISOString(),
    p_membership_id: e.membershipId,
    p_product_id: e.productId,
    p_plan: e.plan,
    p_status: e.status,
    p_email: email,
    p_whop_user_id: e.userId,
    p_period_end: e.currentPeriodEnd?.toISOString() ?? null,
    p_cancel_at_period_end: e.cancelAtPeriodEnd,
    p_manage_url: e.manageUrl,
  });
  if (error) {
    console.error("[whop] could not record membership", error.message);
    return reply(500, { error: "Could not record" });
  }

  console.info(`[whop] ${e.type} ${e.membershipId} ${e.plan}/${e.status}: ${String(data)}`);
  return reply(200, { ok: true, result: data });
}
