import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * WhatsApp Cloud API (Meta). Incoming webhooks are signed with the app secret
 * (X-Hub-Signature-256: sha256=<hex HMAC of the raw body>); anything unsigned is refused.
 */

export const GRAPH_VERSION = "v23.0";

export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret) return false;
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!m) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const given = Buffer.from(m[1], "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function signMetaPayload(rawBody: string, appSecret: string): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
}

/** Meta's "verify this webhook" handshake. Returns the challenge to echo, or null to refuse. */
export function verifySubscription(params: URLSearchParams, verifyToken: string | undefined): string | null {
  if (!verifyToken) return null;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token") ?? "";
  const challenge = params.get("hub.challenge");
  if (mode !== "subscribe" || !challenge || token.length !== verifyToken.length) return null;
  return timingSafeEqual(Buffer.from(token), Buffer.from(verifyToken)) ? challenge : null;
}

export interface InboundMessage {
  phoneNumberId: string;
  waId: string;
  profileName: string | null;
  wamid: string;
  /** Text the customer sent, or null for images, voice notes and the like. */
  text: string | null;
  type: string;
  timestamp: Date;
}

export interface DeliveryStatus {
  phoneNumberId: string;
  wamid: string;
  status: string;
  recipient: string | null;
  errors: Array<{ code: number | null; title: string | null }>;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

/** Messages and delivery statuses from one webhook body. Anything malformed is skipped. */
export function parseWhatsAppWebhook(body: unknown): { messages: InboundMessage[]; statuses: DeliveryStatus[] } {
  const messages: InboundMessage[] = [];
  const statuses: DeliveryStatus[] = [];
  const root = obj(body);
  if (!root || root.object !== "whatsapp_business_account") return { messages, statuses };

  for (const entry of arr(root.entry)) {
    for (const change of arr(obj(entry)?.changes)) {
      const c = obj(change);
      if (c?.field !== "messages") continue;
      const value = obj(c.value);
      const phoneNumberId = str(obj(value?.metadata)?.phone_number_id);
      if (!value || !phoneNumberId) continue;
      const names = new Map<string, string>();
      for (const contact of arr(value.contacts)) {
        const co = obj(contact);
        const id = str(co?.wa_id);
        const name = str(obj(co?.profile)?.name);
        if (id && name) names.set(id, name.slice(0, 80));
      }
      for (const message of arr(value.messages)) {
        const m = obj(message);
        const waId = str(m?.from);
        const wamid = str(m?.id);
        const type = str(m?.type) ?? "unknown";
        if (!m || !waId || !/^[0-9]{5,20}$/.test(waId) || !wamid) continue;
        const seconds = Number(str(m.timestamp));
        messages.push({
          phoneNumberId,
          waId,
          profileName: names.get(waId) ?? null,
          wamid,
          type,
          text: type === "text" ? str(obj(m.text)?.body) : type === "button" ? str(obj(m.button)?.text) : null,
          timestamp: Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date(),
        });
      }
      for (const status of arr(value.statuses)) {
        const s = obj(status);
        const wamid = str(s?.id);
        if (!s || !wamid) continue;
        statuses.push({
          phoneNumberId,
          wamid,
          status: str(s.status) ?? "unknown",
          recipient: str(s.recipient_id),
          errors: arr(s.errors).map((e) => ({ code: typeof obj(e)?.code === "number" ? (obj(e)!.code as number) : null, title: str(obj(e)?.title) })),
        });
      }
    }
  }
  return { messages, statuses };
}

/** WhatsApp shows plain text; the receptionist's replies are already plain. Keeps under Meta's 4096 limit. */
export function toWhatsAppText(reply: string): string {
  return reply.trim().slice(0, 4000);
}

/** Sends a text reply inside the 24-hour customer service window. Throws with Meta's error on failure. */
export async function sendWhatsAppText(phoneNumberId: string, to: string, body: string, accessToken: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchImpl(`https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: true, body: toWhatsAppText(body) } }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => null)) as { messages?: Array<{ id?: string }>; error?: { code?: number; message?: string } } | null;
  if (!res.ok) throw new Error(`WhatsApp send failed (${res.status}${json?.error?.code ? `, code ${json.error.code}` : ""}): ${json?.error?.message ?? "no details"}`);
  return json?.messages?.[0]?.id ?? null;
}
