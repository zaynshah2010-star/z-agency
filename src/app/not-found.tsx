import { ButtonLink } from "@/components/ui/button";
import { SiteRoot } from "@/components/site/site-root";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const { lang, t } = await getT();
  return (
    <SiteRoot lang={lang}>
      <main className="grid min-h-dvh place-items-center px-6">
        <div className="text-center">
          <p className="type-display text-[56px] text-brass">404</p>
          <h1 className="mt-2 text-lg font-medium text-chalk">{t("We couldn't find that page")}</h1>
          <p className="mt-2 text-sm text-mute">{t("Check the link, or head back to the start.")}</p>
          <ButtonLink href="/" variant="secondary" className="mt-6">
            {t("Go home")}
          </ButtonLink>
        </div>
      </main>
    </SiteRoot>
  );
}
