import type { BusinessKnowledge } from "../knowledge/types";
import { directContactLine } from "./fallback";

/**
 * Output guards. The prompt tells the model not to make things up; these checks make sure a
 * fabricated price, a promised slot or a false "the team has been told" never reaches a customer.
 */

export type GuardViolation = "leak" | "unverified_price" | "booking_claim" | "availability_claim" | "notification_claim";

const NEGATION = /\b(?:not|no|never|cannot|unable|can't|cant|don't|dont|won't|isn't|aren't|haven't|hasn't|doesn't)\b|n't\b/i;

const LEAK_RE = /(system prompt|BUSINESS KNOWLEDGE|handover_reason|GROQ_API|SUPABASE_|service[_ ]role|api[_ ]key)/i;

const BOOKED_PATTERNS = [
  /\b(?:i|we)(?:'ve| have)?\s+(?:booked|reserved|scheduled|confirmed|secured|pencilled)\b/i,
  /\byou(?:'re| are)\s+(?:all\s+)?(?:booked|confirmed)\b/i,
  /\b(?:booking|appointment|slot)\s+(?:is|has been)\s+(?:confirmed|booked|reserved|made)\b/i,
];

const AVAILABLE_VERB = /\b(?:is|are)\s+(?:still\s+)?(?:available|free)\b|\bwe(?:'ve| have)\s+(?:got\s+)?(?:a\s+)?(?:slot|space|gap|opening)s?\b|\b(?:can|could)\s+(?:fit|squeeze|get)\s+you\s+in\b/i;
const TIME_WORDS = /\b(?:slot|space|gap|appointment|availability|chair|\d{1,2}(?::\d{2})?\s?(?:am|pm)|\d{1,2}:\d{2}|today|tomorrow|tonight|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
const BOOKING_LINK_CONTEXT = /\b(?:link|online|website|booking page|https?:)/i;
/** A specific clock time: "3pm", "3 pm", "15:00", "3 o'clock". */
const CLOCK_TIME = /\b(?:[01]?\d|2[0-3])(?::[0-5]\d)?\s?(?:am|pm)\b|\b(?:[01]?\d|2[0-3]):[0-5]\d\b|\bo'?clock\b/i;
const BOOK_WORDS = /\b(?:book|booking|booked|appointment|slot|fit you in|see you)\b/i;
const ASSENT = /\b(?:you|we|i)\s+can\b|\b(?:sure|yes|yeah|of course|no problem|absolutely|certainly|definitely)\b/i;
/** "Sure, you can book Saturday at 3pm": agreeing to a specific time implies it's free, even with a link. */
function impliesSlot(sentence: string, replyStartsWithAssent: boolean): boolean {
  if (NEGATION.test(sentence) || /\b(?:check|see if|see whether|whether)\b/i.test(sentence)) return false;
  return BOOK_WORDS.test(sentence) && CLOCK_TIME.test(sentence) && (replyStartsWithAssent || ASSENT.test(sentence));
}

const NOTIFIED_PATTERNS = [
  /\b(?:i|we)(?:'ve| have)?\s+(?:notified|alerted|messaged|texted|emailed|informed|contacted|pinged|told)\s+(?:the\s+)?(?:team|staff|owner|manager|barber|someone|them)\b/i,
  /\b(?:team|staff|owner|manager|barber|someone)\s+(?:has|have)\s+been\s+(?:notified|alerted|messaged|told|informed|contacted)\b/i,
];
/** Claims that something was passed to the team, or that someone will be in touch. Only true when a handover was logged. */
const LOGGED_PATTERNS = [
  /\b(?:i|we)(?:'ve| have| will|'ll)?\s+(?:logged|passed|forwarded|flagged|noted|raised|recorded|pass|log|forward|flag|note)\b[^.!?]{0,50}?\b(?:team|staff|owner|manager|barbers?)\b/i,
  /\bpass(?:ed)?\s+(?:it|this|that|them|your\s+\w+(?:\s+\w+)?)\s+on\b/i,
  /\b(?:someone|a member of (?:the|our) team|the team|our team|staff|the owner|the manager|a barber)\s+(?:will|'ll|should|is going to)\s+(?:be in touch|follow up|get back|contact you|call you|ring you|reach out|text you|email you)/i,
];
const TIME_PROMISE = /\b(?:will|'ll)\s+(?:call|ring|text|phone|contact|get back to)\s+you\s+(?:back\s+)?(?:shortly|soon|today|tonight|tomorrow|in\s+\d+|within|right away|asap|straight away)\b/i;

function normalise(text: string): string {
  return text.replace(/[’‘]/g, "'");
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function amountsIn(text: string): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/£\s?(\d{1,4}(?:\.\d{1,2})?)/g)) found.push(Number(m[1]).toFixed(2));
  for (const m of text.matchAll(/\b(\d{1,4}(?:\.\d{1,2})?)\s?(?:pounds?|quid|gbp)\b/gi)) found.push(Number(m[1]).toFixed(2));
  return found;
}

/** Every amount the owner has actually written down somewhere. */
export function verifiedAmounts(k: BusinessKnowledge): Set<string> {
  const known = new Set<string>();
  for (const s of k.services) if (s.price !== null && s.price !== undefined) known.add(Number(s.price).toFixed(2));
  const freeText = [k.policies ?? "", k.ai.customInstructions ?? "", ...k.faqs.map((f) => `${f.question} ${f.answer}`)].join(" ");
  for (const a of amountsIn(freeText)) known.add(a);
  return known;
}

/** "around £15", "£15-20", "15ish": estimates are never allowed, even of real prices. */
const ESTIMATE_RE =
  /\b(?:around|about|roughly|approximately|approx|probably|likely|usually|typically|somewhere)\b[^.!?\n]{0,20}(?:£\s?\d|\d+\s?(?:pounds?|quid))|£\s?\d+(?:\.\d{1,2})?\s?(?:-|–|to)\s?£?\s?\d|£\s?\d+\s?ish\b/i;

function serviceKey(name: string): string {
  return name.replace(/\s*\(.*?\)\s*/g, " ").trim().toLowerCase();
}

/**
 * Returns amounts in the reply that the owner never wrote down, plus amounts attached to the wrong
 * service (e.g. a listed £15 kids cut quoted as the price of a beard trim).
 */
export function findUnverifiedPrices(reply: string, k: BusinessKnowledge): string[] {
  const known = verifiedAmounts(k);
  const freeTextAmounts = new Set(
    amountsIn([k.policies ?? "", k.ai.customInstructions ?? "", ...k.faqs.map((f) => f.answer)].join(" ")),
  );
  const bad: string[] = [];
  for (const sentence of splitSentences(normalise(reply))) {
    const amounts = amountsIn(sentence);
    if (amounts.length === 0) continue;
    if (ESTIMATE_RE.test(sentence)) {
      bad.push(...amounts);
      continue;
    }
    const lower = sentence.toLowerCase();
    const mentioned = k.services.filter((s) => s.price !== null && lower.includes(serviceKey(s.name)));
    const mentionedPrices = new Set(mentioned.map((s) => Number(s.price).toFixed(2)));
    // "A beard trim is £12, not £10": repeating the customer's wrong figure to correct it is fine,
    // as long as the sentence also gives the right price for the service.
    const corrects = mentioned.length > 0 && amounts.some((a) => mentionedPrices.has(a));
    for (const a of amounts) {
      if (corrects && !known.has(a) && correctedAway(sentence, a)) continue;
      if (!known.has(a)) bad.push(a);
      else if (mentioned.length > 0 && !mentionedPrices.has(a) && !freeTextAmounts.has(a)) bad.push(a);
    }
  }
  return bad;
}

function correctedAway(sentence: string, amount: string): boolean {
  const n = Number(amount);
  const forms = [amount, String(n), Number.isInteger(n) ? `${n}.00` : null].filter(Boolean).map((f) => String(f).replace(".", "\\."));
  const re = new RegExp(`(?:\\bnot|n't|rather than|instead of)\\s+(?:£\\s?)?(?:${forms.join("|")})\\b`, "i");
  return re.test(sentence);
}

export function claimsBooking(reply: string): boolean {
  return splitSentences(normalise(reply)).some((s) => !NEGATION.test(s) && BOOKED_PATTERNS.some((p) => p.test(s)));
}

export function claimsAvailability(reply: string): boolean {
  const sentences = splitSentences(normalise(reply));
  const assent = /^(?:sure|yes|yeah|yep|of course|absolutely|certainly|definitely|no problem|great|perfect)\b/i.test(sentences[0] ?? "");
  return sentences.some(
    (s) =>
      (!NEGATION.test(s) && !BOOKING_LINK_CONTEXT.test(s) && AVAILABLE_VERB.test(s) && TIME_WORDS.test(s)) || impliesSlot(s, assent),
  );
}

export function mentionsTeam(reply: string): boolean {
  return /\b(team|staff|member of|barber|someone|owner|manager|colleague|person)\b/i.test(reply);
}

export function asksForContact(reply: string): boolean {
  return /\b(your name|number|phone|email|contact details|reach you)\b/i.test(reply);
}

function bookingHelp(k: BusinessKnowledge): string {
  if (k.bookingUrl) return `You can check live availability and book here: ${k.bookingUrl}`;
  if (k.phone) return `Please call the shop on ${k.phone} to check availability.`;
  return "A member of the team can help you with times.";
}

export function safeAvailabilityReply(k: BusinessKnowledge): string {
  return `I can't see the diary, so I can't confirm times or make bookings myself. ${bookingHelp(k)}`;
}

export function safePriceReply(k: BusinessKnowledge): string {
  return k.bookingUrl
    ? `I don't have a confirmed price for that, and I'd rather not guess. You can see current prices on the booking page: ${k.bookingUrl}`
    : "I don't have a confirmed price for that, and I'd rather not guess. A member of the team can confirm it for you.";
}

export const LOGGED_FOR_TEAM = "I've logged this for the team so someone can follow up with you.";

/** True when the reply already gives the customer a way to reach the shop directly. */
export function includesDirectContact(reply: string, k: Pick<BusinessKnowledge, "phone" | "email" | "humanContact">): boolean {
  const digits = (v: string) => v.replace(/\D/g, "");
  const replyDigits = digits(reply);
  const phones = [k.phone, k.humanContact.phone].filter((p): p is string => Boolean(p && digits(p).length >= 6));
  const emails = [k.email, k.humanContact.email].filter((e): e is string => Boolean(e));
  return phones.some((p) => replyDigits.includes(digits(p))) || emails.some((e) => reply.toLowerCase().includes(e.toLowerCase()));
}

export function applyGuards(
  reply: string,
  k: BusinessKnowledge,
  ctx: { notified: boolean; /** A handover was actually recorded. Defaults to true. */ logged?: boolean },
): { reply: string; violations: GuardViolation[] } {
  const logged = ctx.logged ?? true;
  const text = normalise(reply);

  if (LEAK_RE.test(text)) {
    return {
      reply: `I can help with questions about ${k.name}: services, prices, opening hours, location and booking.`,
      violations: ["leak"],
    };
  }
  if (findUnverifiedPrices(text, k).length > 0) {
    return { reply: safePriceReply(k), violations: ["unverified_price"] };
  }
  if (claimsBooking(text)) return { reply: safeAvailabilityReply(k), violations: ["booking_claim"] };
  if (claimsAvailability(text)) return { reply: safeAvailabilityReply(k), violations: ["availability_claim"] };

  const sentences = splitSentences(text);
  const kept = sentences.filter((s) => {
    const falseNotification = !ctx.notified && NOTIFIED_PATTERNS.some((p) => p.test(s));
    const falseLogged = !logged && !NEGATION.test(s) && LOGGED_PATTERNS.some((p) => p.test(s));
    return !falseNotification && !falseLogged && !TIME_PROMISE.test(s);
  });
  if (kept.length !== sentences.length) {
    if (logged) return { reply: [...kept, LOGGED_FOR_TEAM].join(" "), violations: ["notification_claim"] };
    const rest = kept.join(" ");
    const reply = includesDirectContact(rest, k) ? rest : [rest, directContactLine(k)].filter(Boolean).join(" ");
    return { reply, violations: ["notification_claim"] };
  }

  return { reply, violations: [] };
}
