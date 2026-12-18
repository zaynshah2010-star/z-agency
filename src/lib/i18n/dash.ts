import type { Lang } from "./languages";
import { DASH_TEXT } from "./dash-text";
import { tableTranslator } from "./dash-core";
import type { Translate } from "./translate";

export { dashDir, dashLocale, tableTranslator } from "./dash-core";

/**
 * Text for the owner's dashboard and the till. Screens are written in English and wrap each phrase in
 * t("…"); the Arabic, Urdu and Hindi versions live in dash-text.ts, keyed by the English. Anything
 * missing shows in English.
 */
export function dashTable(lang: Lang): Record<string, string> {
  if (lang === "en") return {};
  return DASH_TEXT[lang];
}

export function dashTranslator(lang: Lang): Translate {
  return tableTranslator(dashTable(lang));
}
