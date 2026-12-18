import Link from "next/link";
import type { ReactNode } from "react";
import { exitSupportView } from "@/app/admin/actions";
import { daysLeft, trialAllowance, type Access } from "@/lib/billing/access";
import { BRAND } from "@/lib/brand";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/translate";

type Tone = "brass" | "ember" | "steel";

const TONES: Record<Tone, string> = {
  brass: "border-brass/35 bg-brass/[0.06]",
  ember: "border-ember/40 bg-ember/[0.07]",
  steel: "border-steel/40 bg-steel/[0.07]",
};

function Banner({ tone, title, children, action }: { tone: Tone; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === "ember" ? "alert" : "status"}
      className={cn("mb-8 flex flex-col gap-3 rounded-2xl border px-5 py-4 text-sm leading-relaxed text-soft sm:flex-row sm:items-center sm:justify-between", TONES[tone])}
    >
      <div>
        <p className="font-medium text-chalk">{title}</p>
        <p className="mt-1">{children}</p>
      </div>
      {action}
    </div>
  );
}

function PackageLink({ label }: { label: string }) {
  return (
    <Link href="/dashboard/package" className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-brass px-4 text-sm font-medium text-ink transition-colors hover:bg-brass-hi">
      {label}
    </Link>
  );
}

/** Read-only notice for a Super Admin looking at a shop's dashboard. */
export function SupportBanner({ shopName, t }: { shopName: string; t: Translate }) {
  return (
    <Banner
      tone="steel"
      title={t("Support view of {shop}", { shop: shopName })}
      action={
        <form action={exitSupportView}>
          <button type="submit" className="inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] border border-line-strong bg-graphite px-4 text-sm text-chalk hover:bg-smoke">
            {t("Leave support view")}
          </button>
        </form>
      }
    >
      {t("Read-only. It closes when your 30-minute support access ends, and the owner can see that you opened it.")}
    </Banner>
  );
}

export function DevBypassBanner({ t }: { t: Translate }) {
  return (
    <Banner tone="steel" title={t("Development access")}>
      {t("Every feature is on for your Super Admin account without a subscription. This only works outside production.")}
    </Banner>
  );
}

/** What the subscription means for the shop right now, and what to do about it. */
export function SubscriptionBanner({ access, support, t, locale }: { access: Access; support: boolean; t: Translate; locale: string }) {
  if (access.devBypass) return null;
  if (access.suspended) {
    return (
      <Banner tone="ember" title={t("Your assistant is paused")}>
        {t("{brand} has paused this account, so your chat page and website chat are offline. You can still edit your details. Get in touch with us to switch it back on.", { brand: BRAND.name })}
      </Banner>
    );
  }
  const action = (label: string) => (support ? undefined : <PackageLink label={t(label)} />);

  switch (access.status) {
    case "onboarding":
      return (
        <Banner tone="brass" title={t("Your receptionist isn't live yet")} action={action("Choose a package")}>
          {t("Add your services, opening times and FAQs now. Customers can use the receptionist once your trial or subscription is active.")}
        </Banner>
      );
    case "trialing": {
      const left = daysLeft(access.trialEnd);
      const allowance = trialAllowance(access.plan);
      const used = access.trialConversationsUsed ?? 0;
      const ends = access.trialEnd ? t("Your trial ends {date}", { date: formatDateTime(access.trialEnd.toISOString(), locale) }) : t("You're on a trial");
      return (
        <Banner tone="brass" title={left === null ? t("Free trial") : left === 1 ? t("Free trial: 1 day left") : t("Free trial: {n} days left", { n: left })} action={action("Choose a package")}>
          {ends}. {t("{used} of {allowance} trial conversations used.", { used, allowance })}
        </Banner>
      );
    }
    case "past_due":
      return (
        <Banner tone="ember" title={t("Your last payment didn't go through")} action={action("Go to Package")}>
          {t("The receptionist is off for customers until it's paid. Your billing, details and billing history are all still here.")}
        </Banner>
      );
    case "cancelled":
      return (
        <Banner tone="brass" title={t("Your subscription is cancelled")} action={action("Go to Package")}>
          {access.periodEnd
            ? t("Everything keeps working until {date}, then the receptionist switches off.", { date: formatDateTime(access.periodEnd.toISOString(), locale) })
            : t("Everything keeps working until the end of your paid period, then the receptionist switches off.")}
        </Banner>
      );
    case "expired":
      return (
        <Banner tone="ember" title={t("Your subscription has ended")} action={action("Choose a package")}>
          {t("The receptionist is off for customers. Your details and billing history are kept, and everything comes back when you subscribe again.")}
        </Banner>
      );
    default:
      return null;
  }
}
