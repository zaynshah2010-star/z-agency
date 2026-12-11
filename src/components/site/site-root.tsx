import type { ReactNode } from "react";
import type { Lang } from "@/lib/i18n/languages";
import { LANG_META } from "@/lib/i18n/languages";

/** Sets the language and reading direction for a public page (the dashboard stays in English). */
export function SiteRoot({ lang, children, className }: { lang: Lang; children: ReactNode; className?: string }) {
  return (
    <div lang={lang === "en" ? "en-GB" : lang} dir={LANG_META[lang].dir} className={className}>
      {children}
    </div>
  );
}
