import type { Lang } from "./languages";
import { SITE_TEXT } from "./site-text";

/**
 * Website text. Pages are written in English and wrap each sentence in t("…"); the Arabic, Urdu
 * and Hindi versions live in site-text.ts, keyed by the English. Anything missing shows in English.
 */
export type Translate = (english: string, vars?: Record<string, string | number>) => string;

export function translator(lang: Lang): Translate {
  const table = lang === "en" ? null : SITE_TEXT[lang];
  return (english, vars) => {
    let out = table?.[english] ?? english;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}

export const englishT: Translate = translator("en");
