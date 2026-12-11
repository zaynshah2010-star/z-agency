import { cookies, headers } from "next/headers";
import { isLang, LANG_META, type Lang } from "./languages";
import { translator, type Translate } from "./translate";

export const LANG_COOKIE = "zag_lang";

/** The visitor's chosen language, else their browser's (when we speak it), else English. */
export async function getLang(): Promise<Lang> {
  try {
    const chosen = (await cookies()).get(LANG_COOKIE)?.value;
    if (isLang(chosen)) return chosen;
    const accept = (await headers()).get("accept-language") ?? "";
    for (const part of accept.split(",")) {
      const code = part.trim().slice(0, 2).toLowerCase();
      if (isLang(code)) return code;
    }
  } catch {
    // outside a request (build time): English
  }
  return "en";
}

export async function getT(): Promise<{ lang: Lang; t: Translate; dir: "ltr" | "rtl" }> {
  const lang = await getLang();
  return { lang, t: translator(lang), dir: LANG_META[lang].dir };
}
