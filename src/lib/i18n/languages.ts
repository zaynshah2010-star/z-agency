/**
 * Languages the receptionist speaks. Shared by the server (replies, guards) and the chat widget.
 * Customers write in any of these; the receptionist answers in the language of their latest message.
 */

export const LANGS = ["en", "ar", "ur", "hi"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_META: Record<Lang, { native: string; short: string; dir: "ltr" | "rtl" }> = {
  en: { native: "English", short: "EN", dir: "ltr" },
  ar: { native: "العربية", short: "ع", dir: "rtl" },
  ur: { native: "اردو", short: "اردو", dir: "rtl" },
  hi: { native: "हिन्दी", short: "हिं", dir: "ltr" },
};

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

const ARABIC_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN = /[A-Za-z]/g;
/** Letters Urdu uses and Arabic doesn't: ٹ ڈ ڑ ں ھ ہ ۂ ۃ ے ۓ ی ک. */
const URDU_LETTERS = /[ٹڈڑںھہۂۃےۓیک]/;

/**
 * The language a message is written in, from its script. Arabic-script text with Urdu letters is Urdu.
 * Text with no letters (a number, an emoji) keeps `fallback`.
 */
export function detectLanguage(text: string, fallback: Lang = "en"): Lang {
  // Links and emails are Latin whatever language the sentence is in.
  text = text.replace(/https?:\/\/\S+|\S+@\S+/g, " ");
  const arabic = text.match(ARABIC_SCRIPT)?.length ?? 0;
  const deva = text.match(DEVANAGARI)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  // Replies copy service and shop names in English, so a sentence is Arabic, Urdu or Hindi once a
  // good share of its letters are; English text almost never contains those scripts at all.
  const total = arabic + deva + latin;
  if (deva > 0 && deva >= arabic && deva >= total * 0.2) return "hi";
  if (arabic > 0 && arabic >= total * 0.2) return URDU_LETTERS.test(text) ? "ur" : "ar";
  if (latin > 0) return "en";
  return fallback;
}

/** Arabic-Indic, Persian/Urdu and Devanagari digits to 0-9, so prices are checked whatever digits are used. */
export function normaliseDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/٫/g, ".");
}

/** Arabic spelled one way, so patterns match whatever hamza, diacritics or ta marbuta the writer used. */
export function foldArabic(text: string): string {
  return text
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
}
