import type { BusinessKnowledge } from "../knowledge/types";
import type { Lang } from "../i18n/languages";
import { PHRASES, phrases } from "./phrases";

export const CLARIFY_REPLY = PHRASES.en.clarify;
export const STILL_UNCLEAR_REPLY = PHRASES.en.stillUnclear;
export const CONTACT_ASK = PHRASES.en.contactAsk;

export type FallbackKind = "ai_unavailable" | "disabled" | "service_unavailable";

/** Friendly reply used whenever the AI can't answer. Only offers links and numbers the owner provided. */
export function buildFallbackReply(
  k: Pick<BusinessKnowledge, "bookingUrl" | "phone"> | null,
  kind: FallbackKind,
  opts: { logged?: boolean; lang?: Lang } = {},
): string {
  const p = phrases(opts.lang);
  const parts: string[] = [];
  parts.push(kind === "disabled" ? p.assistantOff : p.troubleAnswering);
  if (k?.bookingUrl) parts.push(p.bookOnline(k.bookingUrl));
  if (k?.phone) parts.push(p.callShop(k.phone, Boolean(k.bookingUrl)));
  if (opts.logged) parts.push(p.loggedMessage);
  if (!k?.bookingUrl && !k?.phone && !opts.logged) parts.push(p.tryAgain);
  return parts.join(" ");
}

/**
 * For packages without human handover: point the customer to the shop directly, using only the
 * contact details the owner provided. Never claims a message was passed on.
 */
export function directContactLine(k: Pick<BusinessKnowledge, "name" | "phone" | "email" | "humanContact">, lang?: Lang): string {
  const p = phrases(lang);
  const phone = k.humanContact.phone || k.phone;
  const email = k.humanContact.email || k.email;
  const ways = [phone ? p.call(phone) : null, email ? p.email(email) : null].filter(Boolean);
  if (ways.length === 0) return p.contactShopDirectly(k.name);
  const who = k.humanContact.name ? p.personAt(k.humanContact.name, k.name) : p.someoneAt(k.name);
  return p.toSpeakTo(who, ways.join(p.or));
}
