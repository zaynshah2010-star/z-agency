import { foldArabic, normaliseDigits } from "../i18n/languages";
import type { HandoverReason } from "./types";

/**
 * Deterministic escalation rules. They run before the model, so complaints, refunds and requests for a
 * person are always routed to the team even if the model misses them.
 */
const RULES: Array<{ reason: HandoverReason; patterns: RegExp[] }> = [
  {
    reason: "refund_or_payment",
    patterns: [
      /\brefund/i,
      /\bmoney back\b/i,
      /\b(charged|billed|took)\b.{0,20}\b(twice|double|wrong|too much|extra)\b/i,
      /\bdouble[- ]?charged\b/i,
      /\bovercharg/i,
      /\bcharge ?back\b/i,
      /\b(payment|card) (issue|problem|dispute|declined twice)\b/i,
      /\bdispute\b/i,
    ],
  },
  {
    reason: "complaint",
    patterns: [
      /\bcomplain(t|ts|ing|ed)?\b/i,
      /\b(terrible|awful|horrible|disgusting|unacceptable|rubbish|shocking|appalling)\b/i,
      /\b(ruined|butchered|botched|messed up|wonky|uneven)\b/i,
      /\bnot (happy|pleased|satisfied)\b/i,
      /\b(unhappy|disappointed|furious|livid|angry)\b/i,
      /\brude\b/i,
      /\bworst\b/i,
      /\b(cut|nicked|burned|burnt) me\b/i,
    ],
  },
  {
    reason: "human_requested",
    patterns: [
      /\b(speak|talk|chat)\s+(to|with)\s+(a |an |the )?(someone|somebody|real|actual|human|person|manager|owner|staff|barber|member)/i,
      /\b(real|actual|live)\s+(person|human)\b/i,
      /\bhuman\b/i,
      /\b(call|ring|phone) me( back)?\b/i,
      /\bget (someone|somebody) to (call|ring|contact)\b/i,
    ],
  },
  {
    reason: "unusual_booking",
    patterns: [
      /\bwedding\b/i,
      /\bstag (do|party)\b/i,
      /\bgroup (booking|of)\b/i,
      /\b(for|of)\s+(\d{1,2}|three|four|five|six|seven|eight|nine|ten)\s+(people|of us|lads|guys|kids|boys|men)\b/i,
      /\bhome (visit|call)\b/i,
      /\bhouse call\b/i,
      /\bcome to (my|our) (house|home|hotel|venue|office)\b/i,
      /\b(before|after) (you open|opening|closing|hours)\b/i,
      /\bout of hours\b/i,
      /\bprivate (booking|session|hire)\b/i,
      /\bphoto ?shoot\b/i,
    ],
  },
];

/**
 * The same rules in Arabic (matched after foldArabic), Urdu, Hindi, and Urdu/Hindi typed in Latin
 * letters ("paise wapas", "manager se baat").
 */
const NATIVE_RULES: Array<{ reason: HandoverReason; patterns: RegExp[] }> = [
  {
    reason: "refund_or_payment",
    patterns: [
      /(?:استرجاع|استرداد|ارجاع المبلغ|فلوسي|رجعو?ا? (?:لي )?(?:فلوسي|المبلغ)|(?:خصم|انخصم|سحب|دفعت)\S*\s+مرتين)/,
      /(?:ریفنڈ|پیسے واپس|دو بار (?:کاٹ|چارج))/,
      /(?:रिफ़ंड|रिफंड|पैसे वापस|दो बार (?:कट|चार्ज))/,
      /\b(?:paise wapas|paisa wapas|do baar charge)\b/i,
    ],
  },
  {
    reason: "complaint",
    patterns: [
      /(?:شكوي|اشتكي|اشتكي|سيء|سيئه|زفت|خربو|خرب شعري|بهدل|مو راضي|مش راضي|غير راضي|زعلان|معصب|قليل ادب|وقح|اسوا|جرحني|جرحوني)/,
      /(?:شکایت|بہت برا|خراب کر دیا|ناراض|بدتمیز|کاٹ دیا)/,
      /(?:शिकायत|बहुत बुरा|खराब कर दिया|ख़राब कर दिया|नाराज़|नाराज|बदतमीज़|बदतमीज)/,
      /\b(?:shikayat|bohat bura|bahut bura|kharab kar diya|naraz)\b/i,
    ],
  },
  {
    reason: "human_requested",
    patterns: [
      /(?:ابي|ابغي|اريد|ودي|ممكن|بغيت)\s*(?:اكلم|اتكلم مع|اتواصل مع|احكي مع)\s*(?:شخص|موظف|انسان|احد|المدير|صاحب|الحلاق)/,
      /(?:شخص|موظف|انسان)\s+حقيقي/,
      /(?:اتصل|اتصلوا|كلموني|كلمني)\s+(?:علي|عليا|فيني)/,
      /(?:کسی (?:انسان|بندے|آدمی|شخص) سے بات|مینیجر سے بات|مالک سے بات|مجھے کال کر)/,
      /(?:किसी (?:इंसान|आदमी|व्यक्ति) से बात|मैनेजर से बात|मालिक से बात|मुझे कॉल कर)/,
      /\b(?:kisi (?:insaan|banday|bande|aadmi) se baat|manager se baat|malik se baat|mujhe call kar)/i,
    ],
  },
  {
    reason: "unusual_booking",
    patterns: [
      /(?:عرس|زواج|زفاف|ملكه|حفله|مجموعه|جماعه|زياره منزليه|خدمه منزليه|تجي البيت|تجون البيت|للبيت|خارج الدوام|بعد الدوام|قبل الدوام|جلسه تصوير)/,
      /(?:\d+|اربعه|خمسه|سته|سبعه|ثمانيه|عشره)\s+(?:اشخاص|انفار|نفر|عيال|اولاد|شباب)/,
      /(?:شادی|بارات|ولیمہ|مہندی|گھر آ|گروپ)/,
      /(?:शादी|बारात|घर आ|ग्रुप)/,
      /\b(?:shaadi|shadi|baraat|ghar aa)\w*/i,
    ],
  },
];

/** "Are you a human?" is a question about the bot, not a request for a person. */
const ASKING_ABOUT_BOT = /\bare you (a |an )?(real|human|bot|robot|ai|person)\b/i;

export function detectEscalation(text: string): HandoverReason | null {
  for (const rule of RULES) {
    if (rule.reason === "human_requested" && ASKING_ABOUT_BOT.test(text) && !/\b(speak|talk)\b/i.test(text)) continue;
    if (rule.patterns.some((p) => p.test(text))) return rule.reason;
  }
  const folded = foldArabic(normaliseDigits(text));
  for (const rule of NATIVE_RULES) {
    if (rule.patterns.some((p) => p.test(folded))) return rule.reason;
  }
  return null;
}

/** Cheap check for keyboard mashing or symbols, so the AI isn't called for noise. */
export function looksUnclear(text: string): boolean {
  const t = text.trim();
  if (t.length < 2) return true;
  const letters = t.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return true;
  if (t.length > 4 && letters / t.length < 0.4) return true;
  // Vowel-less "words" only mean keyboard mashing in Latin letters; Arabic, Urdu and Hindi are fine.
  const words = t.toLowerCase().match(/[a-z]+/g) ?? [];
  const nonsense = words.filter((w) => w.length >= 5 && !/[aeiouy]/.test(w)).length;
  return words.length > 0 && nonsense / words.length >= 0.5;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const UK_PHONE_RE = /(?:\+44|\b0)(?:[\s-]?\d){9,10}\b/;
/** Saudi mobiles (05x / +9665x), Pakistani (03x / +923x) and Indian (+91) numbers. */
const GULF_SOUTH_ASIA_PHONE_RE = /(?:\+9665|\b009665|\b05)\d(?:[\s-]?\d){7}\b|(?:\+923|\b03)\d{2}(?:[\s-]?\d){7}\b|\+91[\s-]?[6-9]\d(?:[\s-]?\d){8}\b/;

export function extractContact(text: string): { email?: string; phone?: string } {
  const t = normaliseDigits(text);
  const email = t.match(EMAIL_RE)?.[0];
  const phone = (t.match(UK_PHONE_RE) ?? t.match(GULF_SOUTH_ASIA_PHONE_RE))?.[0]?.replace(/\s+/g, " ").trim();
  return { ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
}

export function isValidContact(value: string): boolean {
  const v = normaliseDigits(value.trim());
  return EMAIL_RE.test(v) || /^(?:\+?\d[\d\s-]{8,16}\d)$/.test(v);
}
