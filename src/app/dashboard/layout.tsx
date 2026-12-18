import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { OnboardingForm } from "@/components/dashboard/onboarding-form";
import { Sidebar } from "@/components/dashboard/sidebar";
import { DevBypassBanner, SubscriptionBanner, SupportBanner } from "@/components/dashboard/subscription-banner";
import { getOwnerContext, getShopAccess } from "@/lib/auth/context";
import { lockedHrefs, STATUS_LABEL } from "@/lib/billing/access";
import { devBypassEnabled } from "@/lib/billing/dev-bypass";
import { getAppUrl, getSupabasePublicEnv } from "@/lib/env";
import { planName } from "@/lib/pricing";
import { getDashT } from "@/lib/i18n/dash-server";
import { dashTable } from "@/lib/i18n/dash";
import { DashLangProvider } from "@/components/dashboard/dash-lang";

export const metadata = { title: "Dashboard", robots: { index: false, follow: false } };
// Signed-in pages: always rendered per request, never built ahead of time.
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  if (!getSupabasePublicEnv()) redirect("/sign-in?setup=missing");

  // The proxy already guards this route; check again here so the page never renders without a session.
  const { supabase, user, business, isAdmin, support } = await getOwnerContext();
  if (!user) redirect("/sign-in");
  const { lang, t, dir, locale } = await getDashT();

  // Admins without a shop of their own go straight to the admin panel (in development they can make a
  // test shop instead).
  if (!business && isAdmin && !devBypassEnabled()) redirect("/admin");

  if (!business) {
    return (
      <DashLangProvider lang={lang} table={dashTable(lang)}>
        <main lang={lang} dir={dir} className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-8">
          <Wordmark />
          <div className="py-14">
            <h1 className="type-display text-[32px] text-chalk">{t("Set up your shop")}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-mute">{t("Start with the basics. You can add prices, opening times and FAQs straight after.")}</p>
            <div className="mt-10">
              <OnboardingForm appUrl={getAppUrl()} />
            </div>
          </div>
        </main>
      </DashLangProvider>
    );
  }

  const access = await getShopAccess();
  const { limits } = access;
  let openHandovers = 0;
  if (limits.enquiryManagement) {
    const { count } = await supabase
      .from("handover_requests")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .neq("status", "resolved");
    openHandovers = count ?? 0;
  }
  const planLabel = access.plan
    ? access.status === "active"
      ? t("{plan} package", { plan: planName(access.plan) })
      : `${planName(access.plan)}: ${t(STATUS_LABEL[access.status]).toLowerCase()}`
    : t("No package yet");

  return (
    <DashLangProvider lang={lang} table={dashTable(lang)}>
    <div lang={lang} dir={dir} className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <Sidebar
        businessName={business.business_name}
        chatUrl={`${getAppUrl()}/b/${business.slug}`}
        openHandovers={openHandovers}
        email={user.email ?? ""}
        isAdmin={isAdmin}
        planLabel={planLabel}
        handoversIncluded={limits.enquiryManagement}
        locked={lockedHrefs(access)}
      />
      <main className="min-w-0 px-5 pb-20 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        <div className="mx-auto max-w-5xl">
          {support ? <SupportBanner shopName={business.business_name} t={t} /> : null}
          {access.devBypass ? <DevBypassBanner t={t} /> : null}
          <SubscriptionBanner access={access} support={support} t={t} locale={locale} />
          {children}
        </div>
      </main>
    </div>
    </DashLangProvider>
  );
}
