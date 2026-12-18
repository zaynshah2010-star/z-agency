import { LANG_META, type Lang } from "./languages";
import type { Translate } from "./translate";

/** Looks a phrase up in one language's table; anything missing stays in English. */
export function tableTranslator(table: Record<string, string>): Translate {
  return (english, vars) => {
    let out = table[english] ?? english;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}

/** Locale for dates and numbers. Western digits throughout, so prices read the same in every language. */
export function dashLocale(lang: Lang): string {
  return { en: "en-GB", ar: "ar-SA-u-nu-latn", ur: "ur-PK-u-nu-latn", hi: "hi-IN-u-nu-latn" }[lang];
}

export function dashDir(lang: Lang): "ltr" | "rtl" {
  return LANG_META[lang].dir;
}

const PATTERNS: [RegExp, string][] = [
  [/^(.+) must be (\d+) characters or fewer\.$/, "{label} must be {n} characters or fewer."],
  [/^(.+) is required\.$/, "{label} is required."],
  [/^(.+) must start with https:\/\/$/, "{label} must start with https://"],
  [/^(.+) doesn't look like a valid link\.$/, "{label} doesn't look like a valid link."],
  [/^(.+) isn't a valid email address\.$/, "{label} isn't a valid email address."],
];

/** Server messages arrive in English; this shows them in the owner's language, field names included. */
export function translateMessage(t: Translate, message: string): string {
  for (const [re, key] of PATTERNS) {
    const m = message.match(re);
    if (m) return t(key, { label: t(m[1]!), n: m[2] ?? "" });
  }
  return t(message);
}
