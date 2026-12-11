import { LIMITS } from "../config";
import type { BusinessKnowledge, Channel } from "../knowledge/types";
import { detectEscalation, extractContact, looksUnclear } from "./escalation";
import { buildFallbackReply, directContactLine } from "./fallback";
import { applyGuards, asksForContact, includesDirectContact, mentionsTeam, type GuardViolation } from "./guards";
import { detectLanguage, type Lang } from "../i18n/languages";
import { phrases } from "./phrases";
import type { LlmClient, LlmMessage } from "./llm";
import { parseModelOutput } from "./parse";
import { buildSystemPrompt } from "./prompt";
import type { ConversationPatch, ConversationStore, HandoverNotifier, StoredMessage } from "./store";
import type { HandoverReason } from "./types";

/**
 * The receptionist brain, shared by every channel (website today; WhatsApp and phone later).
 * A channel adapter turns its inbound event into `IncomingMessage` and sends `reply` back.
 */

export interface IncomingMessage {
  channel: Channel;
  conversationId?: string | null;
  text: string;
  /** The language the customer chose in the chat window, used when the message itself has no letters. */
  lang?: Lang;
}

export interface HandoverInfo {
  id: string;
  reason: HandoverReason;
  needsContact: boolean;
  notified: boolean;
}

export interface ReceptionistResult {
  conversationId: string | null;
  reply: string;
  handover: HandoverInfo | null;
  /** True when the AI could not answer and a safe fallback was used. */
  fallback: boolean;
  violations: GuardViolation[];
  /** The language the reply was written for. */
  lang: Lang;
}

export interface ReceptionistDeps {
  /** null when GROQ_API_KEY is not configured. */
  llm: LlmClient | null;
  store: ConversationStore;
  notifier?: HandoverNotifier | null;
  /**
   * Whether the shop's package includes human handover (default true). Without it nothing is
   * passed to the team: the customer is given the shop's own phone or email instead.
   */
  handover?: boolean;
  now?: () => Date;
  onError?: (error: unknown) => void;
}

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export function normalizeMessage(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

function toLlmMessage(m: StoredMessage): LlmMessage | null {
  if (m.sender === "customer") return { role: "user", content: m.message };
  if (m.sender === "assistant" || m.sender === "staff") return { role: "assistant", content: m.message };
  return null;
}

export async function handleCustomerMessage(
  k: BusinessKnowledge,
  input: IncomingMessage,
  deps: ReceptionistDeps,
): Promise<ReceptionistResult> {
  const text = normalizeMessage(input.text);
  const lang = detectLanguage(text, input.lang ?? "en");
  const p = phrases(lang);
  if (!text) throw new InputError(p.typeMessage);
  if (text.length > LIMITS.maxMessageLength) throw new InputError(p.tooLong(LIMITS.maxMessageLength));

  // The owner switched the assistant off: answer with contact options, store nothing.
  if (!k.ai.enabled) {
    return {
      conversationId: input.conversationId ?? null,
      reply: buildFallbackReply(k, "disabled", { lang }),
      handover: null,
      fallback: true,
      violations: [],
      lang,
    };
  }

  const { store } = deps;
  const now = deps.now?.() ?? new Date();
  const canHandOver = deps.handover ?? true;

  // Only ever continue a conversation that belongs to this business.
  let convo = input.conversationId ? await store.getConversation(input.conversationId) : null;
  if (!convo || convo.businessId !== k.id) {
    convo = await store.createConversation({ businessId: k.id, channel: input.channel });
  }
  if (convo.messageCount >= LIMITS.maxConversationMessages) {
    throw new InputError(p.chatFull);
  }

  const history = await store.getRecentMessages(convo.id, LIMITS.maxHistoryMessages);
  await store.addMessage({ conversationId: convo.id, businessId: k.id, sender: "customer", message: text });

  const patch: ConversationPatch = {};
  const contact = extractContact(text);
  const foundContact = contact.phone ?? contact.email;
  if (!convo.customerContact && foundContact) patch.customerContact = foundContact;

  const ruleReason = detectEscalation(text);
  let handoverReason: HandoverReason | null = null;
  let reply = "";
  let replyEn: string | null = null;
  let fallback = false;
  let unclearCount = convo.unclearCount;

  if (!ruleReason && looksUnclear(text)) {
    // Don't spend an AI call on noise; ask once, then hand over.
    unclearCount += 1;
    if (unclearCount >= 2) {
      handoverReason = "not_understood";
      reply = p.stillUnclear;
    } else {
      reply = p.clarify;
    }
  } else if (!deps.llm) {
    handoverReason = ruleReason ?? "technical_error";
    fallback = true;
  } else {
    try {
      const messages: LlmMessage[] = [
        { role: "system", content: buildSystemPrompt(k, { now, channel: input.channel, handoverHint: ruleReason, handover: canHandOver, lang }) },
        ...history.map(toLlmMessage).filter((m): m is LlmMessage => m !== null),
        { role: "user", content: text },
      ];
      const raw = await deps.llm.complete(messages, { json: true, maxTokens: LIMITS.maxOutputTokens, temperature: 0.3 });
      const out = parseModelOutput(raw);
      reply = out.reply;
      replyEn = out.replyEn;
      if (ruleReason) handoverReason = ruleReason;
      else if (out.handover) handoverReason = out.handoverReason ?? "missing_information";

      if (out.understood) {
        unclearCount = 0;
      } else {
        unclearCount += 1;
        if (unclearCount >= 2 && !handoverReason) handoverReason = "not_understood";
      }
    } catch (error) {
      deps.onError?.(error);
      handoverReason = ruleReason ?? "technical_error";
      fallback = true;
    }
  }

  // Record the handover before writing the reply, so the reply never claims more than happened.
  let handover: HandoverInfo | null = null;
  if (handoverReason && !canHandOver) {
    // No handover on this package: note that they wanted a person, but log and send nothing.
    patch.escalated = true;
  } else if (handoverReason) {
    const customerContact = patch.customerContact ?? convo.customerContact;
    const result = await store.ensureHandover({
      businessId: k.id,
      conversationId: convo.id,
      reason: handoverReason,
      details: text.slice(0, 1000),
      customerName: convo.customerName,
      customerContact,
    });
    let notified = result.notified;
    if (result.created && deps.notifier) {
      try {
        await deps.notifier.notify({
          businessName: k.name,
          reason: handoverReason,
          customerMessage: text,
          customerContact,
          conversationId: convo.id,
        });
        await store.markHandoverNotified(result.id);
        notified = true;
      } catch (error) {
        deps.onError?.(error);
      }
    }
    patch.status = "needs_human";
    patch.escalated = true;
    handover = { id: result.id, reason: handoverReason, needsContact: !customerContact, notified };
  }

  if (fallback) {
    reply = buildFallbackReply(k, "ai_unavailable", { logged: handover !== null, lang });
  }

  // The reply's own language decides the safe wording; the model may answer in English to Arabic, say.
  const replyLang = fallback ? lang : detectLanguage(reply, lang);
  const rp = phrases(replyLang);
  const guarded = applyGuards(reply, k, {
    notified: handover?.notified ?? false,
    logged: handover !== null,
    lang: replyLang,
    gloss: replyEn,
  });
  reply = guarded.reply;

  if (handover && !fallback) {
    if (!mentionsTeam(reply)) reply = `${reply} ${rp.loggedForTeam}`;
    if (handover.needsContact && !asksForContact(reply)) reply = `${reply} ${rp.contactAsk}`;
  }
  if (handoverReason && !canHandOver && !fallback && !includesDirectContact(reply, k)) {
    reply = `${reply} ${directContactLine(k, replyLang)}`;
  }

  await store.addMessage({ conversationId: convo.id, businessId: k.id, sender: "assistant", message: reply });
  await store.updateConversation(convo.id, {
    ...patch,
    unclearCount,
    messageCount: convo.messageCount + 2,
    lastMessagePreview: text.slice(0, 200),
  });

  return { conversationId: convo.id, reply, handover, fallback, violations: guarded.violations, lang: replyLang };
}
