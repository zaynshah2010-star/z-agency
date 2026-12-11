import type { SupabaseClient } from "@supabase/supabase-js";
import { buildFallbackReply } from "../ai/fallback";
import { phrases } from "../ai/phrases";
import { detectLanguage } from "../i18n/languages";
import { createLlmFromEnv } from "../ai/llm";
import { handleCustomerMessage, InputError } from "../ai/receptionist";
import { canStartConversation, type Access } from "../billing/access";
import { SupabaseConversationStore } from "../db/supabase-store";
import { getAppUrl } from "../env";
import { WebhookNotifier } from "../handover/notify";
import { loadKnowledgeByWhatsAppNumber } from "../knowledge/load";
import { rateLimit } from "../rate-limit";
import { sendWhatsAppText, type InboundMessage } from "./meta";

/** A conversation continues while the customer keeps writing within this window (Meta's service window). */
const CONTINUE_WITHIN_MS = 24 * 60 * 60 * 1000;
/** Ignore messages Meta delivers very late (for example after an outage), so nobody gets a stale reply. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

/**
 * WhatsApp is open to a shop when its subscription allows the AI and its package includes WhatsApp.
 * WHATSAPP_PILOT=true opens it to any shop with an active subscription or trial while WhatsApp is being
 * tested, before it is added to the packages.
 */
export function whatsAppAllowed(access: Pick<Access, "canUseAi" | "limits">, pilot: boolean): boolean {
  return access.canUseAi && (access.limits.whatsapp || pilot);
}

export type InboundOutcome = "duplicate" | "stale" | "no_shop" | "paused" | "not_allowed" | "rate_limited" | "not_text" | "trial_full" | "answered" | "failed";

export interface InboundDeps {
  db: SupabaseClient;
  accessToken: string;
  pilot: boolean;
  send?: typeof sendWhatsAppText;
  now?: () => Date;
}

/** One customer message in, one reply sent back. Never throws for a single bad message. */
export async function handleInboundWhatsApp(m: InboundMessage, deps: InboundDeps): Promise<InboundOutcome> {
  const { db, accessToken } = deps;
  const send = deps.send ?? sendWhatsAppText;
  const now = deps.now?.() ?? new Date();

  // Handle each message once, however many times Meta delivers it.
  const dup = await db.from("whatsapp_inbound").insert({ wamid: m.wamid });
  if (dup.error) {
    if (dup.error.code === "23505") return "duplicate";
    throw new Error(`Could not record WhatsApp message: ${dup.error.message}`);
  }
  if (now.getTime() - m.timestamp.getTime() > MAX_AGE_MS) return "stale";

  const loaded = await loadKnowledgeByWhatsAppNumber(db, m.phoneNumberId);
  if (!loaded) return "no_shop";
  if (loaded.suspended) return "paused";
  const { knowledge, access, webhookUrl } = loaded;
  const reply = (text: string) => send(m.phoneNumberId, m.waId, text, accessToken);
  const lang = detectLanguage(m.text ?? "");

  if (!whatsAppAllowed(access, deps.pilot) || !knowledge.ai.enabled) {
    await reply(buildFallbackReply(knowledge, "disabled", { lang }));
    return "not_allowed";
  }
  if (!(await rateLimit(`wa:${m.phoneNumberId}:${m.waId}`, 15, 60, db))) return "rate_limited";
  if (!m.text) {
    await reply(phrases(lang).notText);
    return "not_text";
  }

  // Continue this customer's recent conversation, or start one with their WhatsApp number already saved.
  const since = new Date(now.getTime() - CONTINUE_WITHIN_MS).toISOString();
  const recent = await db
    .from("conversations")
    .select("id")
    .eq("business_id", knowledge.id)
    .eq("channel", "whatsapp")
    .eq("wa_id", m.waId)
    .neq("status", "closed")
    .gte("last_message_at", since)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (recent.error) throw new Error(recent.error.message);
  let conversationId = (recent.data as { id: string } | null)?.id ?? null;

  if (!conversationId) {
    if (!canStartConversation(access).ok) {
      await reply(buildFallbackReply(knowledge, "service_unavailable", { lang }));
      return "trial_full";
    }
    const created = await db
      .from("conversations")
      .insert({ business_id: knowledge.id, channel: "whatsapp", wa_id: m.waId, customer_name: m.profileName, customer_contact: `+${m.waId}` })
      .select("id")
      .single();
    if (created.error || !created.data) throw new Error(created.error?.message ?? "Could not start a conversation");
    conversationId = (created.data as { id: string }).id;
  }

  const canHandOver = access.limits.humanHandover;
  try {
    const result = await handleCustomerMessage(
      knowledge,
      { channel: "whatsapp", conversationId, text: m.text },
      {
        llm: createLlmFromEnv(),
        store: new SupabaseConversationStore(db),
        notifier: webhookUrl && canHandOver ? new WebhookNotifier(webhookUrl, getAppUrl()) : null,
        handover: canHandOver,
        onError: (error) => console.error("[whatsapp] AI or notification error", error instanceof Error ? `${error.name}: ${error.message}` : error),
      },
    );
    await reply(result.reply);
    return "answered";
  } catch (error) {
    if (error instanceof InputError) {
      await reply(error.message);
      return "failed";
    }
    console.error("[whatsapp] could not answer", error instanceof Error ? error.message : error);
    await reply(buildFallbackReply(knowledge, "service_unavailable", { lang })).catch(() => null);
    return "failed";
  }
}
