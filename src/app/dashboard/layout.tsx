import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { OnboardingForm } from "@/components/dashboard/onboarding-form";
import { Sidebar } from "@/components/dashboard/sidebar";
import { isPlatformAdmin } from "@/lib/auth/admin";
import { getOwnerContext, getOwnerEntitlement } from "@/lib/auth/context";
import { BRAND } from "@/lib/brand";
import { getAppUrl, getSupabasePublicEnv } from "@/lib/env";
import { planName } from "@/lib/pricing";

export const metadata = { title: "Dashboard", robots: { index: false, follow: false } };
// Signed-in pages: always rendered per request, never built ahead of time.
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  if (!getSupabasePublicEnv()) redirect("/sign-in?setup=missing");

  // The proxy already guards this route; check again here so the page never renders without a session.
  const { supabase, user, business } = await getOwnerContext();
  if (!user) redirect("/sign-in");

  const isAdmin = await isPlatformAdmin();
  // Admins without a shop of their own go straight to the admin panel.
  if (!business && isAdmin) redirect("/admin");

  if (!business) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-8">
        <Wordmark />
        <div className="py-14">
          <h1 className="type-display text-[32px] text-chalk">Set up your shop</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-mute">
            Start with the basics. You can add prices, opening times and FAQs straight after.
          </p>
          <div className="mt-10">
            <OnboardingForm appUrl={getAppUrl()} />
          </div>
        </div>
      </main>
    );
  }

  const entitlement = await getOwnerEntitlement();
  const { limits } = entitlement;
  let openHandovers = 0;
  if (limits.enquiryManagement) {
    const { count } = await supabase
      .from("handover_requests")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .neq("status", "resolved");
    openHandovers = count ?? 0;
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <Sidebar
        businessName={business.business_name}
        chatUrl={`${getAppUrl()}/b/${business.slug}`}
        openHandovers={openHandovers}
        email={user.email ?? ""}
        isAdmin={isAdmin}
        planLabel={entitlement.plan ? `${planName(entitlement.plan)} package` : "No package yet"}
        handoversIncluded={limits.enquiryManagement}
      />
      <main className="min-w-0 px-5 pb-20 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        <div className="mx-auto max-w-5xl">
          {business.suspended ? (
            <div role="alert" className="mb-8 rounded-2xl border border-ember/40 bg-ember/[0.07] px-5 py-4 text-sm leading-relaxed text-soft">
              <p className="font-medium text-chalk">Your assistant is paused</p>
              <p className="mt-1">
                {BRAND.name} has paused this account, so your chat page and website chat are offline. You can still edit your details.
                Get in touch with us to switch it back on.
              </p>
            </div>
          ) : !limits.websiteChat ? (
            <div role="status" className="mb-8 flex flex-col gap-3 rounded-2xl border border-brass/35 bg-brass/[0.06] px-5 py-4 text-sm leading-relaxed text-soft sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-chalk">Your receptionist isn't live yet</p>
                <p className="mt-1">
                  Set everything up and test it from your chat page. Customers can use it once your package is active.
                </p>
              </div>
              <Link href="/dashboard/package" className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-brass px-4 text-sm font-medium text-ink transition-colors hover:bg-brass-hi">
                Choose a package
              </Link>
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
  );
}
