import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { SiteRoot } from "@/components/site/site-root";
import { getT } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const { lang, t } = await getT();
  return (
    <SiteRoot lang={lang}>
      <main className="flex min-h-dvh flex-col px-5 py-8 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="w-fit rounded-md">
            <Wordmark />
          </Link>
          <LanguageSwitcher lang={lang} label={t("Language")} />
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[380px]">{children}</div>
        </div>
      </main>
    </SiteRoot>
  );
}
