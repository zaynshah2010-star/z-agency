import { isLang } from "@/lib/i18n/languages";
import { NextResponse } from "next/server";
import { createLlmFromEnv } from "@/lib/ai/llm";
import { handleCustomerMessage, InputError } from "@/lib/ai/receptionist";
import { EphemeralStore, DEMO_CONVERSATION_ID } from "@/lib/demo/ephemeral-store";
import { groomRoomKnowledge } from "@/lib/demo/groom-room";
import { getAppUrl } from "@/lib/env";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { DEMO_LIMITS, validateDemoChatRequest } from "@/lib/validation/demo-chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Homepage demo: the same receptionist (prompt, escalation rules and output guards) as real shops,
 * answering for a fictional shop. Nothing is saved, nothing is sent to anyone, and the Groq key never
 * leaves the server.
 */
export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  if (raw.length > DEMO_LIMITS.maxRequestBytes) return reply(413, { error: "That's a bit long for the demo. Please shorten it." });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Invalid request." });
  }
  const parsed = validateDemoChatRequest(body);
  if (!parsed.ok) return reply(parsed.status, { error: parsed.error });
  const { message, history, unclearCount } = parsed.value;
  const chosen = (body as Record<string, unknown>)?.lang;
  const lang = isLang(chosen) ? chosen : "en";

  const db = getSupabaseAdmin();
  const { perVisitor, global } = DEMO_LIMITS;
  if (!(await rateLimit(`demo-chat:${clientKey(request)}`, perVisitor.limit, perVisitor.windowSeconds, db))) {
    return reply(429, { error: "You've tried a lot of questions. Please wait a few minutes and try again." });
  }
  if (!(await rateLimit("demo-chat:all", global.limit, global.windowSeconds, db))) {
    return reply(429, { error: "The demo is very busy today. Please try again later, or book a demo with us." });
  }

  const knowledge = groomRoomKnowledge(getAppUrl());
  const store = new EphemeralStore(knowledge.id, history, unclearCount);
  try {
    const result = await handleCustomerMessage(
      knowledge,
      { channel: "web", conversationId: DEMO_CONVERSATION_ID, text: message, lang },
      {
        llm: createLlmFromEnv(),
        store,
        notifier: null,
        // Starter behaviour, the package on sale today: it points customers to the shop instead of handing over.
        handover: false,
        onError: (error) => console.error("[demo-chat] AI error", error instanceof Error ? `${error.name}: ${error.message}` : error),
      },
    );
    return reply(200, {
      reply: result.reply,
      fallback: result.fallback,
      unclearCount: store.patch.unclearCount ?? unclearCount,
    });
  } catch (error) {
    if (error instanceof InputError) return reply(400, { error: error.message });
    console.error("[demo-chat] failed", error instanceof Error ? error.message : error);
    return reply(503, { error: "The demo couldn't answer just now. Please try again in a moment." });
  }
}
