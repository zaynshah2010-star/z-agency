import { after } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { processShop } from "@/lib/zatca/service";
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
    // A receipt already sent to ZATCA gets a credit note.
    if (ok) after(() => processShop(db, till.businessId).then(() => undefined, (e) => console.error("zatca", e)));
    return ok ? json(200, { ok: true, today: await todayByBarber(db, till) }) : json(409, { error: "Too late to undo. Ask the owner to cancel it." });
  }
  if (body.action === "today") return json(200, { today: await todayByBarber(db, till) });
  if (body.action === "receipt") {
    // The ZATCA receipt for a payment from this till, once it's been made (a second or two after Paid).
    if (typeof body.paymentId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.paymentId)) return json(400, { error: "Unknown payment." });
    const { data: pay } = await db.from("payments").select("id").eq("id", body.paymentId).eq("device_id", till.deviceId).maybeSingle();
    if (!pay) return json(404, { error: "Unknown payment." });
    const { data: doc } = await db.from("zatca_documents").select("uuid, number").eq("payment_id", body.paymentId).eq("kind", "invoice").maybeSingle();
    if (!doc) return json(200, { ready: false });
    const d = doc as { uuid: string; number: string };
    const url = `${getAppUrl()}/r/${d.uuid}`;
    return json(200, { ready: true, number: d.number, url, qr: await qrSvg(url).catch(() => null) });
  }

  const parsed = parsePaymentInput(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  const saved = await recordPayment(db, till, parsed.value);
  if (!saved.ok) return json(400, { error: saved.error });
  // Make and report the ZATCA receipt right after answering (only for shops connected to ZATCA).
  after(() => processShop(db, till.businessId).then(() => undefined, (e) => console.error("zatca", e)));
  const { data: unit } = await db.from("zatca_units").select("business_id").eq("business_id", till.businessId).maybeSingle();
  const feedbackUrl = `${getAppUrl()}/feedback/${till.slug}?p=${saved.id}`;
  const feedbackQr = await qrSvg(feedbackUrl).catch(() => null);
  return json(200, { ok: true, paymentId: saved.id, amount: saved.amount, service: saved.service, feedbackQr, zatca: Boolean(unit), today: await todayByBarber(db, till) });
}
