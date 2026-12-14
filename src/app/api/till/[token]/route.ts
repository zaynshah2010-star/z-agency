import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getAppUrl } from "@/lib/env";
import { qrSvg } from "@/lib/qr";
import { rateLimit } from "@/lib/rate-limit";
import { loadTill, parsePaymentInput, recordPayment, todayByBarber, undoPayment } from "@/lib/takings/till";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** The shop till: log a payment, undo the last one, or read today's per-barber totals. The link is the key. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const db = getSupabaseAdmin();
  if (!db) return json(503, { error: "The till isn't available right now." });
  const { token } = await params;
  const till = await loadTill(db, token);
  if (!till) return json(404, { error: "This till link isn't active. Ask the owner for a new one." });
  if (!(await rateLimit(`till:${till.deviceId}`, 60, 60, db))) return json(429, { error: "Too many taps. Wait a moment." });

  const raw = await request.text().catch(() => "");
  if (raw.length > 2000) return json(413, { error: "Request too large." });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    return json(400, { error: "Invalid request." });
  }

  if (body.action === "undo") {
    const ok = await undoPayment(db, till, body.paymentId);
    return ok ? json(200, { ok: true, today: await todayByBarber(db, till) }) : json(409, { error: "Too late to undo. Ask the owner to cancel it." });
  }
  if (body.action === "today") return json(200, { today: await todayByBarber(db, till) });

  const parsed = parsePaymentInput(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  const saved = await recordPayment(db, till, parsed.value);
  if (!saved.ok) return json(400, { error: saved.error });
  const feedbackUrl = `${getAppUrl()}/feedback/${till.slug}?p=${saved.id}`;
  const feedbackQr = await qrSvg(feedbackUrl).catch(() => null);
  return json(200, { ok: true, paymentId: saved.id, amount: saved.amount, service: saved.service, feedbackQr, today: await todayByBarber(db, till) });
}
