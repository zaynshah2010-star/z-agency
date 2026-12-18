"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n/languages";
import { dashLocale, tableTranslator } from "@/lib/i18n/dash-core";
import type { Translate } from "@/lib/i18n/translate";

type Ctx = { lang: Lang; t: Translate; locale: string };
const DashLang = createContext<Ctx>({ lang: "en", t: (s, v) => tableTranslator({})(s, v), locale: "en-GB" });

/** Gives client components the owner's language. Only that language's phrases are sent to the browser. */
export function DashLangProvider({ lang, table, children }: { lang: Lang; table: Record<string, string>; children: ReactNode }) {
  const value = useMemo(() => ({ lang, t: tableTranslator(table), locale: dashLocale(lang) }), [lang, table]);
  return <DashLang.Provider value={value}>{children}</DashLang.Provider>;
}

export function useDashT(): Ctx {
  return useContext(DashLang);
}
