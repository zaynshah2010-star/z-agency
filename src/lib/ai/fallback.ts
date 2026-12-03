import type { BusinessKnowledge } from "../knowledge/types";

export const CLARIFY_REPLY =
  "Sorry, I didn't quite catch that. Are you asking about prices, opening times, where we are, or booking?";
export const STILL_UNCLEAR_REPLY = "Sorry, I'm still not sure I've understood what you need.";
export const CONTACT_ASK = "Could you share your name and the best phone number or email to reach you?";

export type FallbackKind = "ai_unavailable" | "disabled" | "service_unavailable";

/** Friendly reply used whenever the AI can't answer. Only offers links and numbers the owner provided. */
export function buildFallbackReply(
  k: Pick<BusinessKnowledge, "bookingUrl" | "phone"> | null,
  kind: FallbackKind,
  opts: { logged?: boolean } = {},
): string {
  const parts: string[] = [];
  parts.push(
    kind === "disabled"
      ? "Our online assistant is switched off at the moment."
      : "Sorry, I'm having trouble answering right now.",
  );
  if (k?.bookingUrl) parts.push(`You can book online here: ${k.bookingUrl}`);
  if (k?.phone) parts.push(`${k.bookingUrl ? "Or call" : "You can call"} the shop on ${k.phone}.`);
  if (opts.logged) parts.push("I've logged your message so the team can follow up.");
  if (!k?.bookingUrl && !k?.phone && !opts.logged) parts.push("Please try again in a few minutes.");
  return parts.join(" ");
}

/**
 * For packages without human handover: point the customer to the shop directly, using only the
 * contact details the owner provided. Never claims a message was passed on.
 */
export function directContactLine(k: Pick<BusinessKnowledge, "name" | "phone" | "email" | "humanContact">): string {
  const phone = k.humanContact.phone || k.phone;
  const email = k.humanContact.email || k.email;
  const ways = [phone ? `call ${phone}` : null, email ? `email ${email}` : null].filter(Boolean);
  if (ways.length === 0) return `Please contact ${k.name} directly to speak to someone.`;
  const who = k.humanContact.name ? `${k.humanContact.name} at ${k.name}` : `someone at ${k.name}`;
  return `To speak to ${who}, please ${ways.join(" or ")}.`;
}
