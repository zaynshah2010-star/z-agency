import { NextResponse } from "next/server";
import { recordWhopAdjustment, recordWhopMembership, recordWhopPayment } from "@/lib/billing/service";
import { fetchMemberEmail, parseWhopEvent, readWebhookHeaders, verifyWhopSignature } from "@/lib/billing/whop";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 256_000;

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Whop → Zagency. Memberships starting, changing, being cancelled or ending, and payments succeeding or
 * failing, become the shop's subscription and billing history. Every delivery is signature-checked;
 * anything unsigned is refused before it is read. This is the only way a payment changes a subscription.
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

  const db = getSupabaseAdmin();
  if (!db) {
    console.error("[whop] SUPABASE_SERVICE_ROLE_KEY is not set; cannot record the event");
    return reply(503, { error: "Not configured" });
  }
  const webhookId = headers.id!;

  try {
    if (parsed.kind === "adjustment") {
      const e = parsed.event;
      const result = await recordWhopAdjustment(db, webhookId, e);
      console.info(`[whop] ${e.type} ${e.id} ${e.status ?? ""}: ${result}`);
      return reply(200, { ok: true, result });
    }
    if (parsed.kind === "payment") {
      const e = parsed.event;
      const result = await recordWhopPayment(db, webhookId, e);
      console.info(`[whop] ${e.type} ${e.membershipId} ${e.plan}: ${result}`);
      return reply(200, { ok: true, result });
    }

    const e = parsed.event;
    let email = e.email;
    const apiKey = process.env.WHOP_API_KEY?.trim();
    if (!email && e.memberId && apiKey) {
      email = await fetchMemberEmail(e.memberId, apiKey).catch(() => null);
    }
    const result = await recordWhopMembership(db, webhookId, e, email);
    console.info(`[whop] ${e.type} ${e.membershipId} ${e.plan}/${e.status}: ${result}`);
    return reply(200, { ok: true, result });
  } catch (error) {
    console.error("[whop] could not record event", error instanceof Error ? error.message : error);
    return reply(500, { error: "Could not record" });
  }
}
