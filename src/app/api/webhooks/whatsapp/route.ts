import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { handleInboundWhatsApp } from "@/lib/whatsapp/inbound";
import { parseWhatsAppWebhook, verifyMetaSignature, verifySubscription } from "@/lib/whatsapp/meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 512 * 1024;

const reply = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Meta's one-time check when the webhook is saved: echo the challenge if the verify token matches. */
export async function GET(request: Request) {
  const challenge = verifySubscription(new URL(request.url).searchParams, process.env.WHATSAPP_VERIFY_TOKEN?.trim());
  if (!challenge) return new Response("Forbidden", { status: 403 });
  return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
}

/**
 * Meta → Zagency. Customer messages to a shop's WhatsApp number. Every delivery must be signed with the
 * app secret; anything else is refused before it is read. The reply goes back through the Cloud API.
 */
export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!appSecret || !accessToken) {
    console.error("[whatsapp] WHATSAPP_APP_SECRET or WHATSAPP_ACCESS_TOKEN is not set");
    return reply(503, { error: "Not configured" });
  }

  const raw = await request.text().catch(() => "");
  if (!raw || raw.length > MAX_BODY_BYTES) return reply(400, { error: "Invalid body" });
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), appSecret)) {
    return reply(401, { error: "Invalid signature" });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid JSON" });
  }
  const { messages, statuses } = parseWhatsAppWebhook(body);

  // Delivery failures, so problems like an undelivered message show up in the logs (no message content).
  for (const s of statuses) {
    if (s.status === "failed") {
      const errors = s.errors.map((e) => `${e.code ?? "?"} ${e.title ?? ""}`.trim()).join("; ");
      console.warn(`[whatsapp] delivery failed to …${(s.recipient ?? "").slice(-4)}: ${errors || "no details"}`);
    }
  }
  if (!messages.length) return reply(200, { ok: true });

  const db = getSupabaseAdmin();
  if (!db) {
    console.error("[whatsapp] SUPABASE_SERVICE_ROLE_KEY is not set");
    return reply(503, { error: "Not configured" });
  }

  const pilot = process.env.WHATSAPP_PILOT?.trim() === "true";
  const outcomes: string[] = [];
  for (const m of messages) {
    try {
      outcomes.push(await handleInboundWhatsApp(m, { db, accessToken, pilot }));
    } catch (error) {
      console.error("[whatsapp] message failed", error instanceof Error ? error.message : error);
      outcomes.push("error");
    }
  }
  console.info(`[whatsapp] ${outcomes.join(", ")}`);
  return reply(200, { ok: true });
}
