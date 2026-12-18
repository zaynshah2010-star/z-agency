import "server-only";
import { getLang } from "./server";
import { dashDir, dashLocale, dashTranslator } from "./dash";

/** The owner's chosen language (same cookie as the website), with its translator. */
export async function getDashT() {
  const lang = await getLang();
  return { lang, t: dashTranslator(lang), dir: dashDir(lang), locale: dashLocale(lang) };
}
