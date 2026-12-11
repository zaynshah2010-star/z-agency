import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { getT } from "@/lib/i18n/server";
import { SiteRoot } from "@/components/site/site-root";

export const metadata: Metadata = {
  title: "Demo booking page",
  robots: { index: false, follow: true },
};

/** Where the demo shop's booking link goes. Real shops' receptionists link to their own booking page. */
export default async function DemoBookingPage() {
  const { lang, t } = await getT();
  return (
    <SiteRoot lang={lang}>
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 py-8 sm:px-8">
      <Link href="/" className="w-fit rounded-md" aria-label={t("{brand} home", { brand: BRAND.name })}>
        <Wordmark />
      </Link>
      <div className="flex flex-1 flex-col justify-center py-16">
        <h1 className="type-display text-[34px] text-chalk sm:text-[42px]">{t("This is where your booking page opens")}</h1>
        <p className="mt-5 text-[16px] leading-relaxed text-soft">
          {t(
            "The Groom Room is a fictional shop, so there's nothing to book here. For a real shop, this link opens their own booking page, such as Fresha, Booksy or Square. {brand} sends customers there; it doesn't make bookings itself.",
            { brand: BRAND.name },
          )}
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <ButtonLink href="/#demo" size="lg">
            {t("Back to the demo")}
          </ButtonLink>
          <ButtonLink href="/demo" variant="secondary" size="lg">
            {t("Book a free demo")}
          </ButtonLink>
        </div>
      </div>
    </main>
    </SiteRoot>
  );
}
