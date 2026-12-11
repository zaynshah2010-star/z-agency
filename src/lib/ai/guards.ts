import type { BusinessKnowledge } from "../knowledge/types";
import { foldArabic, normaliseDigits, type Lang } from "../i18n/languages";
import { directContactLine } from "./fallback";
import { phrases } from "./phrases";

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

/*
 * The same checks in Arabic, Urdu and Hindi. Arabic is matched after foldArabic, so write these
 * without hamza or diacritics, with ه for ة and ي for ى. A reply in those languages is also checked
 * through its English translation (see applyGuards), so these are a second line, not the only one.
 */
interface NativeRules {
  negation: RegExp;
  booked: RegExp[];
  available: RegExp;
  timeWords: RegExp;
  linkContext: RegExp;
  notified: RegExp[];
  logged: RegExp[];
  timePromise: RegExp;
  estimate: RegExp;
}

const NATIVE: Record<Exclude<Lang, "en">, NativeRules> = {
  ar: {
    negation: /(?:^|[\s،])(?:لا|لم|لن|ليس|ليست|مو|مب|مش|ما|غير|بدون)(?=\s)/,
    booked: [
      /(?:تم|قد تم)\s+(?:حجز|تاكيد|تثبيت)/,
      /(?:حجزت|حجزنا|اكدت|اكدنا|ثبت|ثبتنا)\s+(?:لك|لكم)?\s*(?:موعد|الموعد|حجز|موعدك|حجزك)/,
      /(?:موعدك|حجزك|الموعد|الحجز)\s+(?:مكد|موكد|مثبت|محجوز|تم)/,
    ],
    available: /(?:متاح|متوفر|فاضي|شاغر|يوجد موعد|فيه موعد|في موعد|عندنا موعد|نقدر ندخلك|نقدر نستقبلك)/,
    timeWords: /(?:موعد|مواعيد|اليوم|بكره|بكرا|غدا|الليله|الصباح|الصبح|المساء|العصر|الظهر|الساعه|\d{1,2}(?::\d{2})?|الاحد|الاثنين|الثلاثاء|الاربعاء|الخميس|الجمعه|السبت)/,
    linkContext: /(?:رابط|الرابط|موقع|صفحه الحجز|اونلاين|https?:)/,
    notified: [
      /(?:ابلغت|ابلغنا|بلغت|بلغنا|راسلت|راسلنا|اخبرت|اخبرنا|نبهت|نبهنا|تواصلت مع|تواصلنا مع)\s+(?:ال)?(?:فريق|موظف|مدير|حلاق|صاحب|احد)/,
      /(?:تم|قد تم)\s+(?:ابلاغ|اخطار|اخبار|تنبيه)/,
    ],
    logged: [
      /(?:سجلت|سجلنا|حولت|حولنا|رفعت|رفعنا|ارسلت|ارسلنا|مررت|ساسجل|سنسجل|سارسل|سنرسل|ساحول|سنحول|سارفع)[^.!?؟]{0,50}(?:فريق|موظف|مدير|حلاق|صاحب)/,
      /(?:سيتواصل|سوف يتواصل|راح يتواصل|بيتواصل|سيتصل|سوف يتصل|سيرد عليك|سيرجع لك|بيرجع لك)/,
    ],
    timePromise: /(?:يتواصل|يتصل|يرد|يرجع)[^.!?؟]{0,30}(?:قريبا|اليوم|بكره|غدا|خلال|حالا|فورا)/,
    estimate: /(?:تقريبا|حوالي|في حدود|بين\s+\d)/,
  },
  ur: {
    negation: /(?:نہیں|نہ|مت)/,
    booked: [/(?:بک|بُک)\s*(?:کر دی|کر دیا|کردی|کردیا|ہو گئی|ہوگئی|ہو گیا|ہوگیا)/, /(?:بکنگ|اپوائنٹمنٹ|وقت)\s*(?:کنفرم|پکی|پکا|ہو گئی|ہوگئی)/],
    available: /(?:دستیاب|خالی|جگہ ہے|وقت ہے|ٹائم ہے)/,
    timeWords: /(?:آج|کل|شام|صبح|دوپہر|رات|بجے|\d{1,2}(?::\d{2})?)/,
    linkContext: /(?:لنک|ویب سائٹ|آن لائن|https?:)/,
    notified: [/(?:ٹیم|عملے|مالک|مینیجر|حجام|باربر)\s*(?:کو)\s*(?:بتا دیا|بتادیا|اطلاع دے دی|میسج کر دیا)/],
    logged: [
      /(?:ٹیم|عملہ|مالک|مینیجر|کوئی)[^.!?؟۔]{0,40}(?:رابطہ کرے گا|رابطہ کریں گے|کال کرے گا|کال کریں گے|جواب دے گا|جواب دیں گے)/,
      /(?:آگے بھیج|نوٹ کر لیا|درج کر لیا|درج کر دیا)/,
    ],
    timePromise: /(?:جلد|آج|کل|ابھی|فوراً)[^.!?؟۔]{0,30}(?:رابطہ|کال|جواب)/,
    estimate: /(?:تقریباً|تقریبا|لگ بھگ|کے قریب|کے آس پاس)/,
  },
  hi: {
    negation: /(?:नहीं|ना|मत)/,
    booked: [/(?:बुक)\s*(?:कर दिया|कर दी|हो गया|हो गई|हो गयी)/, /(?:बुकिंग|अपॉइंटमेंट|समय)\s*(?:कन्फ़र्म|कन्फर्म|पक्की|पक्का|हो गई|हो गयी)/],
    available: /(?:उपलब्ध|खाली|जगह है|टाइम है|समय है)/,
    timeWords: /(?:आज|कल|शाम|सुबह|दोपहर|रात|बजे|\d{1,2}(?::\d{2})?)/,
    linkContext: /(?:लिंक|वेबसाइट|ऑनलाइन|https?:)/,
    notified: [/(?:टीम|स्टाफ़|स्टाफ|मालिक|मैनेजर|नाई|बार्बर)\s*(?:को)\s*(?:बता दिया|सूचित कर दिया|मैसेज कर दिया|सूचना दे दी)/],
    logged: [
      /(?:टीम|स्टाफ़|स्टाफ|मालिक|मैनेजर|कोई)[^.!?।]{0,40}(?:संपर्क करेगा|संपर्क करेंगे|कॉल करेगा|कॉल करेंगे|जवाब देगा|जवाब देंगे)/,
      /(?:आगे भेज|नोट कर लिया|दर्ज कर लिया|दर्ज कर दिया)/,
    ],
    timePromise: /(?:जल्दी|आज|कल|अभी|तुरंत)[^.!?।]{0,30}(?:संपर्क|कॉल|जवाब)/,
    estimate: /(?:लगभग|करीब|क़रीब|तकरीबन|आसपास)/,
  },
};

function nativeRules(lang: Lang | undefined): NativeRules | null {
  return lang && lang !== "en" ? NATIVE[lang] : null;
}

/** Text prepared for matching: one apostrophe, 0-9 digits and folded Arabic spelling. */
function normalise(text: string): string {
  return foldArabic(normaliseDigits(text.replace(/[’‘]/g, "'")));
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?؟۔।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const CURRENCY_AFTER = "(?:pounds?|quid|gbp|sar|riyals?|ريال|ر\\.س|جنيه|باوند|استرليني|پاؤنڈ|روپے|ریال|रुपये|रुपए|पाउंड|रियाल)";
const AMOUNT_AFTER_RE = new RegExp(`(\\d{1,4}(?:\\.\\d{1,2})?)\\s?${CURRENCY_AFTER}`, "gi");

function amountsIn(text: string): string[] {
  const t = normaliseDigits(text);
  const found: string[] = [];
  for (const m of t.matchAll(/(?:£|﷼|₹|SAR|Rs\.?)\s?(\d{1,4}(?:\.\d{1,2})?)/gi)) found.push(Number(m[1]).toFixed(2));
  for (const m of t.matchAll(AMOUNT_AFTER_RE)) found.push(Number(m[1]).toFixed(2));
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

/** "around £15", "£15-20", "15ish", "about SAR 40": estimates are never allowed, even of real prices. */
const ESTIMATE_RE =
  /\b(?:around|about|roughly|approximately|approx|probably|likely|usually|typically|somewhere)\b[^.!?\n]{0,20}(?:(?:£|SAR)\s?\d|\d+\s?(?:pounds?|quid|sar|riyals?))|(?:£|SAR)\s?\d+(?:\.\d{1,2})?\s?(?:-|–|to)\s?(?:£|SAR)?\s?\d|(?:£|SAR)\s?\d+\s?ish\b/i;

function serviceKey(name: string): string {
  return name.replace(/\s*\(.*?\)\s*/g, " ").trim().toLowerCase();
}

/**
 * Returns amounts in the reply that the owner never wrote down, plus amounts attached to the wrong
 * service (e.g. a listed £15 kids cut quoted as the price of a beard trim).
 */
export function findUnverifiedPrices(reply: string, k: BusinessKnowledge, lang?: Lang): string[] {
  const native = nativeRules(lang);
  const known = verifiedAmounts(k);
  const freeTextAmounts = new Set(
    amountsIn([k.policies ?? "", k.ai.customInstructions ?? "", ...k.faqs.map((f) => f.answer)].join(" ")),
  );
  const bad: string[] = [];
  for (const sentence of splitSentences(normalise(reply))) {
    const amounts = amountsIn(sentence);
    if (amounts.length === 0) continue;
    if (ESTIMATE_RE.test(sentence) || (native && native.estimate.test(sentence))) {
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

export function claimsBooking(reply: string, lang?: Lang): boolean {
  const native = nativeRules(lang);
  return splitSentences(normalise(reply)).some(
    (s) =>
      (!NEGATION.test(s) && BOOKED_PATTERNS.some((p) => p.test(s))) ||
      (native !== null && !native.negation.test(s) && native.booked.some((p) => p.test(s))),
  );
}

export function claimsAvailability(reply: string, lang?: Lang): boolean {
  const native = nativeRules(lang);
  const sentences = splitSentences(normalise(reply));
  const assent = /^(?:sure|yes|yeah|yep|of course|absolutely|certainly|definitely|no problem|great|perfect)\b/i.test(sentences[0] ?? "");
  return sentences.some(
    (s) =>
      (!NEGATION.test(s) && !BOOKING_LINK_CONTEXT.test(s) && AVAILABLE_VERB.test(s) && TIME_WORDS.test(s)) ||
      impliesSlot(s, assent) ||
      (native !== null && !native.negation.test(s) && !native.linkContext.test(s) && native.available.test(s) && native.timeWords.test(s)),
  );
}

export function mentionsTeam(reply: string): boolean {
  const t = foldArabic(reply);
  return (
    /\b(team|staff|member of|barber|someone|owner|manager|colleague|person)\b/i.test(t) ||
    /(?:فريق|موظف|حلاق|صاحب المحل|المدير|ٹیم|عملہ|مالک|مینیجر|टीम|स्टाफ|मालिक|मैनेजर)/.test(t)
  );
}

export function asksForContact(reply: string): boolean {
  const t = foldArabic(reply);
  return (
    /\b(your name|number|phone|email|contact details|reach you)\b/i.test(t) ||
    /(?:اسمك|رقم|جوال|جوالك|بريد|ایمیل|ای میل|نمبر|نام|नाम|नंबर|फ़ोन|फोन|ईमेल)/.test(t)
  );
}

function bookingHelp(k: BusinessKnowledge, lang?: Lang): string {
  const p = phrases(lang);
  if (k.bookingUrl) return p.bookHere(k.bookingUrl);
  if (k.phone) return p.callForTimes(k.phone);
  return p.teamCanHelpTimes;
}

export function safeAvailabilityReply(k: BusinessKnowledge, lang?: Lang): string {
  return `${phrases(lang).cantSeeDiary} ${bookingHelp(k, lang)}`;
}

export function safePriceReply(k: BusinessKnowledge, lang?: Lang): string {
  const p = phrases(lang);
  return k.bookingUrl ? `${p.noConfirmedPrice} ${p.pricesOnBookingPage(k.bookingUrl)}` : `${p.noConfirmedPrice} ${p.teamCanConfirmPrice}`;
}

export const LOGGED_FOR_TEAM = phrases("en").loggedForTeam;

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
  ctx: {
    notified: boolean;
    /** A handover was actually recorded. Defaults to true. */
    logged?: boolean;
    /** Language of the reply. Defaults to English. */
    lang?: Lang;
    /** The model's English translation of a non-English reply, checked with the English rules too. */
    gloss?: string | null;
  },
): { reply: string; violations: GuardViolation[] } {
  const logged = ctx.logged ?? true;
  const lang = ctx.lang ?? "en";
  const native = nativeRules(lang);
  const p = phrases(lang);
  const text = normalise(reply);
  const gloss = native && ctx.gloss?.trim() ? normalise(ctx.gloss) : null;

  if (LEAK_RE.test(text) || (gloss !== null && LEAK_RE.test(gloss))) {
    return { reply: p.canOnlyHelp(k.name), violations: ["leak"] };
  }
  if (findUnverifiedPrices(text, k, lang).length > 0 || (gloss !== null && findUnverifiedPrices(gloss, k).length > 0)) {
    return { reply: safePriceReply(k, lang), violations: ["unverified_price"] };
  }
  if (claimsBooking(text, lang) || (gloss !== null && claimsBooking(gloss))) {
    return { reply: safeAvailabilityReply(k, lang), violations: ["booking_claim"] };
  }
  if (claimsAvailability(text, lang) || (gloss !== null && claimsAvailability(gloss))) {
    return { reply: safeAvailabilityReply(k, lang), violations: ["availability_claim"] };
  }

  const badEnglish = (s: string) =>
    (!ctx.notified && NOTIFIED_PATTERNS.some((r) => r.test(s))) ||
    (!logged && !NEGATION.test(s) && LOGGED_PATTERNS.some((r) => r.test(s))) ||
    TIME_PROMISE.test(s);
  const badNative = (s: string) =>
    native !== null &&
    ((!ctx.notified && native.notified.some((r) => r.test(s))) ||
      (!logged && !native.negation.test(s) && native.logged.some((r) => r.test(s))) ||
      native.timePromise.test(s));

  const sentences = splitSentences(text);
  const original = splitSentences(normaliseDigits(reply));
  const glossSentences = gloss !== null ? splitSentences(gloss) : [];
  // When the translation lines up sentence for sentence, a claim it shows drops that same sentence.
  const aligned = glossSentences.length === sentences.length;
  const drop = sentences.map((s, i) => badEnglish(s) || badNative(s) || (aligned && badEnglish(glossSentences[i]!)));
  const glossOnly = !aligned && glossSentences.some(badEnglish);

  if (drop.some(Boolean) || glossOnly) {
    const kept = glossOnly ? [] : original.filter((_, i) => !drop[i]);
    if (logged) return { reply: [...kept, p.loggedForTeam].join(" "), violations: ["notification_claim"] };
    const rest = kept.join(" ");
    const out = includesDirectContact(rest, k) ? rest : [rest, directContactLine(k, lang)].filter(Boolean).join(" ");
    return { reply: out, violations: ["notification_claim"] };
  }

  return { reply, violations: [] };
}
