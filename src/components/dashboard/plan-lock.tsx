import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/panel";
import type { SubscriptionStatus } from "@/lib/billing/access";
import type { Translate } from "@/lib/i18n/translate";
import { getDashT } from "@/lib/i18n/dash-server";

/** Shown in place of a feature the shop's package doesn't include. */
export function PlanLock({
  title,
  children,
  compact = false,
  action = "See packages",
  t = (s) => s,
}: {
  title: string;
  children: ReactNode;
  compact?: boolean;
  action?: string;
  t?: Translate;
}) {
  return (
    <div className={compact ? "px-5 py-6 sm:px-6" : "rounded-2xl border border-line bg-charcoal px-6 py-12 text-center"}>
      <div className={compact ? "flex items-start gap-3" : ""}>
        <span className={compact ? "mt-0.5 text-mute" : "mx-auto grid h-11 w-11 place-items-center rounded-full border border-line-strong text-mute"}>
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className={compact ? "min-w-0" : "mt-4"}>
          <p className={compact ? "text-sm font-medium text-chalk" : "type-display text-[20px] text-chalk"}>{t(title)}</p>
          <p className={compact ? "mt-1 text-[13px] leading-relaxed text-mute" : "mx-auto mt-2 max-w-md text-sm leading-relaxed text-mute"}>{children}</p>
          <ButtonLink href="/dashboard/package" variant="secondary" size={compact ? "sm" : "md"} className={compact ? "mt-3" : "mt-6"}>
            {t(action)}
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

const AREA_LOCK_COPY: Record<SubscriptionStatus, { title: string; body: string }> = {
  onboarding: {
    title: "Opens when your receptionist goes live",
    body: "This part of the dashboard starts working once your trial or subscription is active.",
  },
  past_due: {
    title: "Paused until your payment goes through",
    body: "Your last payment didn't go through, so this is paused. Nothing has been deleted: it all comes back as soon as the payment is made.",
  },
  expired: {
    title: "Paused while your subscription is ended",
    body: "Your subscription has ended, so this is paused. Nothing has been deleted: it all comes back when you subscribe again.",
  },
  trialing: { title: "Not available", body: "This isn't part of your trial." },
  active: { title: "Not available", body: "This isn't part of your package." },
  cancelled: { title: "Not available", body: "This isn't part of your package." },
};

/** A whole dashboard page the shop's subscription status doesn't open (checked on the server). */
export async function AreaLocked({ title, description, status }: { title: string; description?: string; status: SubscriptionStatus }) {
  const copy = AREA_LOCK_COPY[status];
  const { t } = await getDashT();
  return (
    <>
      <PageHeader title={t(title)} description={description ? t(description) : undefined} />
      <PlanLock title={copy.title} action="Go to Package" t={t}>
        {t(copy.body)}
      </PlanLock>
    </>
  );
}
