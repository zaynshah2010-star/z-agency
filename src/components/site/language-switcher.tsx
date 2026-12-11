"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { isLang, LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";

const COOKIE = "zag_lang";

/** Chooses the website's language. Remembered for a year in a cookie; the page re-renders on the server. */
export function LanguageSwitcher({ lang, label, className }: { lang: Lang; label: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong ps-3 pe-1.5 text-[13.5px] text-soft transition-colors focus-within:border-brass/60 hover:text-chalk",
        pending && "opacity-60",
        className,
      )}
    >
      <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <select
        value={lang}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          if (!isLang(next)) return;
          document.cookie = `${COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
          start(() => router.refresh());
        }}
        className="h-full cursor-pointer appearance-none bg-transparent pe-1.5 text-inherit focus:outline-none"
      >
        {LANGS.map((l) => (
          <option key={l} value={l} lang={l} className="bg-charcoal text-chalk">
            {LANG_META[l].native}
          </option>
        ))}
      </select>
    </label>
  );
}
