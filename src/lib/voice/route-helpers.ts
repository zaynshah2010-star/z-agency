import { getAppUrl } from "../env";
import { getSupabaseAdmin } from "../supabase/admin";
import { twiml, verifyTwilioSignature } from "./twilio";

const xml = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/xml", "Cache-Control": "no-store" } });

/**
 * Reads and checks a Twilio webhook. The signature covers the public URL Twilio called, so it's rebuilt
 * from the app's own address rather than trusting proxy headers.
 */
export async function readTwilioRequest(request: Request): Promise<
  { ok: true; params: Record<string, string>; db: NonNullable<ReturnType<typeof getSupabaseAdmin>>; pilot: boolean } | { ok: false; response: Response }
> {
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  if (!token || !accountSid) {
    console.error("[voice] TWILIO_AUTH_TOKEN or TWILIO_ACCOUNT_SID is not set");
    return { ok: false, response: xml(twiml("<Reject/>"), 503) };
  }
  const raw = await request.text().catch(() => "");
  if (raw.length > 64 * 1024) return { ok: false, response: new Response("Too large", { status: 413 }) };
  const params: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(raw)) params[k] = v;

  const url = new URL(request.url);
  const publicUrl = `${getAppUrl()}${url.pathname}${url.search}`;
  if (!verifyTwilioSignature(publicUrl, params, request.headers.get("x-twilio-signature"), token) || params.AccountSid !== accountSid) {
    return { ok: false, response: new Response("Forbidden", { status: 403 }) };
  }
  if (!/^CA[0-9a-f]{32}$/.test(params.CallSid ?? "")) return { ok: false, response: new Response("Bad request", { status: 400 }) };

  const db = getSupabaseAdmin();
  if (!db) {
    console.error("[voice] SUPABASE_SERVICE_ROLE_KEY is not set");
    return { ok: false, response: xml(twiml("<Reject/>"), 503) };
  }
  return { ok: true, params, db, pilot: process.env.TWILIO_PILOT?.trim() === "true" };
}

export function respondUrl(): string {
  return `${getAppUrl()}/api/voice/twilio/respond`;
}

export { xml };
