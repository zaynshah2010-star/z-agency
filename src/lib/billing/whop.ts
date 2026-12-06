import { createHmac, timingSafeEqual } from "node:crypto";
import { planForWhopProduct, type PlanId } from "../pricing";

/**
 * Whop webhooks follow the Standard Webhooks spec: an HMAC-SHA256 over
 * "{webhook-id}.{webhook-timestamp}.{raw body}", base64-encoded, sent as "v1,<signature>".
 * Whop's secret (ws_…) is used exactly as given, as the HMAC key.
 */

export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

export type VerifyResult = { ok: true } | { ok: false; reason: "missing_headers" | "stale" | "bad_signature" };

export interface WebhookHeaders {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
}

export function readWebhookHeaders(headers: Headers): WebhookHeaders {
  return {
    id: headers.get("webhook-id"),
    timestamp: headers.get("webhook-timestamp"),
    signature: headers.get("webhook-signature"),
  };
}

export function signWhopPayload(secret: string, id: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", secret).update(`${id}.${timestamp}.${rawBody}`).digest("base64");
}

export function verifyWhopSignature(
  rawBody: string,
  h: WebhookHeaders,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifyResult {
  if (!h.id || !h.timestamp || !h.signature || !/^\d{1,12}$/.test(h.timestamp)) return { ok: false, reason: "missing_headers" };
  if (Math.abs(nowSeconds - Number(h.timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, reason: "stale" };

  const expected = Buffer.from(signWhopPayload(secret, h.id, h.timestamp, rawBody));
  // The header can carry several space-separated signatures (during secret rotation).
  const valid = h.signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  return valid ? { ok: true } : { ok: false, reason: "bad_signature" };
}

/* ---------- payloads ---------- */

export interface MembershipEvent {
  type: string;
  /** When the event happened; used so an older event never overwrites a newer one. */
  occurredAt: Date;
  membershipId: string;
  productId: string;
  plan: PlanId;
  status: string;
  email: string | null;
  userId: string | null;
  memberId: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
  manageUrl: string | null;
}

/** A charge on a Zagency membership succeeding or failing (first payment, renewal or retry). */
export interface PaymentEvent {
  type: string;
  occurredAt: Date;
  paymentId: string;
  membershipId: string;
  productId: string;
  plan: PlanId;
  succeeded: boolean;
  /** Amount charged, in pence (or the currency's minor unit). Null if Whop didn't say. */
  amountPence: number | null;
  currency: string | null;
  /** For example subscription_create or subscription_cycle (a renewal). */
  billingReason: string | null;
}

/** A refund or dispute on a payment. Recorded in billing history; doesn't change access by itself. */
export interface AdjustmentEvent {
  type: string;
  occurredAt: Date;
  kind: "refund" | "dispute";
  id: string;
  status: string | null;
  paymentId: string | null;
  membershipId: string | null;
  amountPence: number | null;
  currency: string | null;
}

export type ParsedEvent =
  | { kind: "membership"; event: MembershipEvent }
  | { kind: "payment"; event: PaymentEvent }
  | { kind: "adjustment"; event: AdjustmentEvent }
  | { kind: "ignored"; reason: string };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Whop sends ISO strings on the current API and unix seconds on older versions. */
export function toDate(v: unknown): Date | null {
  if (typeof v === "number" && Number.isFinite(v)) return new Date(v < 1e12 ? v * 1000 : v);
  if (typeof v === "string" && v.trim()) {
    if (/^\d+$/.test(v.trim())) return toDate(Number(v.trim()));
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

function safeManageUrl(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && (u.hostname === "whop.com" || u.hostname.endsWith(".whop.com")) ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Whop amounts are decimal strings or numbers in major units ("99.00", 99), sometimes wrapped in an object. */
export function toMinorUnits(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.round(v * 100);
  if (typeof v === "string" && /^\d{1,9}(\.\d{1,4})?$/.test(v.trim())) return Math.round(Number(v.trim()) * 100);
  const o = obj(v);
  return o && "amount" in o ? toMinorUnits(o.amount) : null;
}

function parseAdjustment(type: string, envelope: Obj, data: Obj, fallbackTime: Date): ParsedEvent {
  const kind = /^refund[._]/.test(type) ? "refund" : "dispute";
  const id = str(data.id);
  if (!id) return { kind: "ignored", reason: "missing_ids" };
  const payment = obj(data.payment);
  const paymentId = str(data.payment_id) ?? str(payment?.id) ?? str(data.payment);
  const membershipId = str(data.membership_id) ?? str(obj(data.membership)?.id) ?? str(obj(payment?.membership)?.id) ?? str(payment?.membership_id);
  // Only payments we know about (Zagency products) can be matched; the database ignores the rest.
  if (!paymentId && !membershipId) return { kind: "ignored", reason: "no_payment" };
  const rawCurrency = str(data.currency) ?? str(payment?.currency);
  return {
    kind: "adjustment",
    event: {
      type,
      occurredAt: toDate(envelope.timestamp) ?? toDate(envelope.created_at) ?? toDate(data.updated_at) ?? toDate(data.created_at) ?? fallbackTime,
      kind,
      id,
      status: str(data.status)?.slice(0, 60) ?? null,
      paymentId,
      membershipId,
      amountPence: toMinorUnits(data.amount ?? data.total),
      currency: rawCurrency && /^[a-z]{3}$/i.test(rawCurrency) ? rawCurrency.toUpperCase() : null,
    },
  };
}

function parsePayment(type: string, envelope: Obj, data: Obj, fallbackTime: Date): ParsedEvent {
  const outcome = /^payment[._](succeeded|failed)$/.exec(type)?.[1];
  if (!outcome) return { kind: "ignored", reason: `event ${type}` };
  const paymentId = str(data.id);
  const membershipId = str(data.membership_id) ?? str(obj(data.membership)?.id) ?? str(data.membership);
  const productId = str(data.product_id) ?? str(obj(data.product)?.id) ?? str(data.product);
  const plan = planForWhopProduct(productId);
  if (!paymentId || !productId) return { kind: "ignored", reason: "missing_ids" };
  if (!plan) return { kind: "ignored", reason: "other_product" };
  // One-off charges that aren't part of a membership don't change a subscription.
  if (!membershipId) return { kind: "ignored", reason: "no_membership" };

  const total = data.total ?? data.final_amount ?? data.subtotal ?? data.amount;
  const rawCurrency = str(data.currency) ?? str(obj(data.total)?.currency);
  return {
    kind: "payment",
    event: {
      type,
      occurredAt: toDate(envelope.timestamp) ?? toDate(envelope.created_at) ?? toDate(data.paid_at) ?? toDate(data.created_at) ?? fallbackTime,
      paymentId,
      membershipId,
      productId,
      plan,
      succeeded: outcome === "succeeded",
      amountPence: toMinorUnits(total),
      currency: rawCurrency && /^[a-z]{3}$/i.test(rawCurrency) ? rawCurrency.toUpperCase() : null,
      billingReason: str(data.billing_reason)?.slice(0, 100) ?? null,
    },
  };
}

/**
 * Normalises a membership or payment event from any Whop API version we've seen. Anything that isn't for
 * one of the Zagency products is ignored (the same Whop account sells other things).
 */
export function parseWhopEvent(body: unknown, fallbackTime: Date): ParsedEvent {
  const envelope = obj(body);
  if (!envelope) return { kind: "ignored", reason: "not_an_object" };
  const type = str(envelope.type) ?? str(envelope.action) ?? "";
  const data = obj(envelope.data);
  if (/^payment[._]/.test(type)) return data ? parsePayment(type, envelope, data, fallbackTime) : { kind: "ignored", reason: "no_data" };
  if (/^(refund|dispute)[._](created|updated)$/.test(type)) {
    return data ? parseAdjustment(type, envelope, data, fallbackTime) : { kind: "ignored", reason: "no_data" };
  }
  if (!/^membership[._]/.test(type)) return { kind: "ignored", reason: `event ${type || "unknown"}` };
  if (!data) return { kind: "ignored", reason: "no_data" };

  const membershipId = str(data.id);
  const productId = str(obj(data.product)?.id) ?? str(data.product_id) ?? str(data.product);
  const plan = planForWhopProduct(productId);
  if (!membershipId || !productId) return { kind: "ignored", reason: "missing_ids" };
  if (!plan) return { kind: "ignored", reason: "other_product" };

  // Current API: status. Older API: a "valid" flag.
  const status = str(data.status) ?? (data.valid === true ? "active" : data.valid === false ? "expired" : null);
  if (!status) return { kind: "ignored", reason: "no_status" };

  const user = obj(data.user);
  const member = obj(data.member);
  const rawEmail = str(user?.email) ?? str(data.email) ?? str(member?.email);
  const email = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail.toLowerCase() : null;

  return {
    kind: "membership",
    event: {
      type,
      occurredAt: toDate(envelope.timestamp) ?? toDate(envelope.created_at) ?? fallbackTime,
      membershipId,
      productId,
      plan,
      status: status.toLowerCase(),
      email,
      userId: str(user?.id) ?? str(data.user_id),
      memberId: str(member?.id) ?? str(data.member_id),
      currentPeriodEnd: toDate(data.current_period_end) ?? toDate(data.renewal_period_end) ?? toDate(data.expires_at),
      cancelAtPeriodEnd: typeof data.cancel_at_period_end === "boolean" ? data.cancel_at_period_end : null,
      manageUrl: safeManageUrl(data.manage_url),
    },
  };
}

/**
 * Optional: when a webhook carries no email, look it up with WHOP_API_KEY
 * (needs the member:basic:read and member:email:read permissions).
 */
export async function fetchMemberEmail(memberId: string, apiKey: string, timeoutMs = 2500): Promise<string | null> {
  if (!/^mber_[A-Za-z0-9]+$/.test(memberId)) return null;
  const res = await fetch(`https://api.whop.com/api/v1/members/${memberId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = obj(await res.json().catch(() => null));
  const email = str(body?.email);
  return email && EMAIL_RE.test(email) ? email.toLowerCase() : null;
}
