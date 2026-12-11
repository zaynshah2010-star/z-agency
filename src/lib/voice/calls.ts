import type { SupabaseClient } from "@supabase/supabase-js";
import { buildFallbackReply } from "../ai/fallback";
import { createLlmFromEnv } from "../ai/llm";
import { handleCustomerMessage, InputError } from "../ai/receptionist";
import { canStartConversation, type Access } from "../billing/access";
import { SupabaseConversationStore } from "../db/supabase-store";
import { getAppUrl } from "../env";
import { WebhookNotifier } from "../handover/notify";
import { loadKnowledgeByVoiceNumber } from "../knowledge/load";
import { isGoodbye, normaliseNumber, sayAndHangUp, sayAndListen, toSpoken } from "./twilio";

/** Longest a call can go back and forth before it's wrapped up (keeps costs bounded). */
export const MAX_TURNS = 12;

export function phoneAllowed(access: Pick<Access, "canUseAi" | "limits">, pilot: boolean): boolean {
  return access.canUseAi && (access.limits.phone || pilot);
}

export interface CallParams {
  callSid: string;
  from: string | null;
  to: string | null;
}

export interface CallDeps {
  db: SupabaseClient;
  pilot: boolean;
  /** Absolute URL of the respond route, without query. */
  respondUrl: string;
}

const SORRY = "Sorry, I can't take calls for this shop right now. Please try again later.";

async function load(db: SupabaseClient, to: string | null) {
  const number = normaliseNumber(to);
  return number ? loadKnowledgeByVoiceNumber(db, number) : null;
}

/** A new call: greet the caller and start listening. Returns TwiML. */
export async function startCall(p: CallParams, deps: CallDeps): Promise<string> {
  const loaded = await load(deps.db, p.to);
  if (!loaded || loaded.suspended) return sayAndHangUp(SORRY);
  const { knowledge, access } = loaded;
  if (!phoneAllowed(access, deps.pilot) || !knowledge.ai.enabled || !canStartConversation(access).ok) {
    return sayAndHangUp(toSpoken(buildFallbackReply(knowledge, "disabled")));
  }

  const caller = normaliseNumber(p.from);
  const { data, error } = await deps.db
    .from("conversations")
    .insert({ business_id: knowledge.id, channel: "phone", call_sid: p.callSid, customer_contact: caller })
    .select("id")
    .single();
  if (error || !data) {
    // Twilio retried the same call: carry on with the one already started.
    if (error?.code !== "23505") throw new Error(error?.message ?? "Could not start a call");
  }
  return sayAndListen(
    `Hi, you're through to ${knowledge.name}. I'm the virtual assistant. I can help with prices, opening times, where we are and booking. What can I help with?`,
    `${deps.respondUrl}?turn=1`,
  );
}

/** The caller said something (or nothing). Returns TwiML. */
export async function continueCall(p: CallParams & { speech: string; turn: number }, deps: CallDeps): Promise<string> {
  const loaded = await load(deps.db, p.to);
  if (!loaded || loaded.suspended) return sayAndHangUp(SORRY);
  const { knowledge, access, webhookUrl } = loaded;
  if (!phoneAllowed(access, deps.pilot)) return sayAndHangUp(toSpoken(buildFallbackReply(knowledge, "disabled")));

  const next = `${deps.respondUrl}?turn=${p.turn + 1}`;
  const speech = p.speech.trim();
  if (!speech) {
    return p.turn >= 2 && p.turn % 2 === 0
      ? sayAndHangUp("I didn't catch anything, so I'll let you go. Thanks for calling.")
      : sayAndListen("Sorry, I didn't catch that. Could you say it again?", next);
  }
  if (isGoodbye(speech)) return sayAndHangUp(`Thanks for calling ${knowledge.name}. Bye for now.`);
  if (p.turn > MAX_TURNS) {
    return sayAndHangUp(toSpoken(`Thanks for calling. For anything else, ${buildFallbackReply(knowledge, "service_unavailable").replace(/^Sorry, I'm having trouble answering right now\. /, "")}`));
  }

  const convo = await deps.db.from("conversations").select("id").eq("call_sid", p.callSid).eq("business_id", knowledge.id).maybeSingle();
  if (convo.error || !convo.data) return sayAndHangUp(toSpoken(buildFallbackReply(knowledge, "service_unavailable")));
  const conversationId = (convo.data as { id: string }).id;

  const canHandOver = access.limits.humanHandover;
  try {
    const result = await handleCustomerMessage(
      knowledge,
      { channel: "phone", conversationId, text: speech.slice(0, 1000) },
      {
        llm: createLlmFromEnv(),
        store: new SupabaseConversationStore(deps.db),
        notifier: webhookUrl && canHandOver ? new WebhookNotifier(webhookUrl, getAppUrl()) : null,
        handover: canHandOver,
        onError: (error) => console.error("[voice] AI or notification error", error instanceof Error ? `${error.name}: ${error.message}` : error),
      },
    );
    return sayAndListen(`${toSpoken(result.reply)} Is there anything else?`, next);
  } catch (error) {
    if (error instanceof InputError) return sayAndListen(error.message, next);
    console.error("[voice] could not answer", error instanceof Error ? error.message : error);
    return sayAndHangUp(toSpoken(buildFallbackReply(knowledge, "service_unavailable")));
  }
}
