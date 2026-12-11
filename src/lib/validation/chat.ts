import { LIMITS } from "../config";
import { isValidContact } from "../ai/escalation";
import { isUuid, SLUG_RE } from "../utils";
import { isLang, type Lang } from "../i18n/languages";

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string; status: number };

export interface ChatRequest {
  slug: string;
  conversationId: string | null;
  message: string;
  /** The language chosen in the chat window. */
  lang: Lang;
}

export function validateChatRequest(body: unknown): Validated<ChatRequest> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request.", status: 400 };
  const b = body as Record<string, unknown>;

  if (typeof b.slug !== "string" || !SLUG_RE.test(b.slug)) return { ok: false, error: "Unknown shop.", status: 400 };

  let conversationId: string | null = null;
  if (b.conversationId !== undefined && b.conversationId !== null) {
    if (!isUuid(b.conversationId)) return { ok: false, error: "Invalid conversation.", status: 400 };
    conversationId = b.conversationId;
  }

  if (typeof b.message !== "string") return { ok: false, error: "Please type a message.", status: 400 };
  const message = b.message.trim();
  if (!message) return { ok: false, error: "Please type a message.", status: 400 };
  if (message.length > LIMITS.maxMessageLength) {
    return {
      ok: false,
      error: `Please keep messages under ${LIMITS.maxMessageLength.toLocaleString("en-GB")} characters.`,
      status: 413,
    };
  }
  return { ok: true, value: { slug: b.slug, conversationId, message, lang: isLang(b.lang) ? b.lang : "en" } };
}

export interface ContactRequest {
  slug: string;
  conversationId: string;
  name: string;
  contact: string;
}

export function validateContactRequest(body: unknown): Validated<ContactRequest> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request.", status: 400 };
  const b = body as Record<string, unknown>;
  if (typeof b.slug !== "string" || !SLUG_RE.test(b.slug)) return { ok: false, error: "Unknown shop.", status: 400 };
  if (!isUuid(b.conversationId)) return { ok: false, error: "Invalid conversation.", status: 400 };
  const name = typeof b.name === "string" ? b.name.trim() : "";
  const contact = typeof b.contact === "string" ? b.contact.trim() : "";
  if (!name || name.length > 80) return { ok: false, error: "Please enter your name.", status: 400 };
  if (!contact || contact.length > 200 || !isValidContact(contact)) {
    return { ok: false, error: "Please enter a valid phone number or email.", status: 400 };
  }
  return { ok: true, value: { slug: b.slug, conversationId: b.conversationId, name, contact } };
}
