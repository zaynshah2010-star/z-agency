import { Check, Clock, Minus } from "lucide-react";
import { PlanCard } from "@/components/marketing/pricing-section";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { STATUS_LABEL, STATUS_TONE, trialAllowance, type Access } from "@/lib/billing/access";
import { eventLabel, formatMoney } from "@/lib/billing/history";
import { BRAND } from "@/lib/brand";
import { limitsFor, planName, PLANS, PRICING_NOTE, type PlanId, type PlanLimits } from "@/lib/pricing";
import { formatDate, startOfMonthInLondon } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getDashT } from "@/lib/i18n/dash-server";
import { translator, type Translate } from "@/lib/i18n/translate";

export const metadata = { title: "Package" };

type EventRow = {
  id: number;
  event_type: string;
  plan_id: string | null;
  amount_pence: number | null;
  currency: string | null;
  period_end: string | null;
  occurred_at: string;
};

function includedRows(l: PlanLimits, t: Translate): Array<{ label: string; value: boolean | "soon" | string }> {
  return [
    { label: "Website receptionist (chat page and website chat)", value: l.websiteChat },
    { label: "Human handover: customers can ask for a person", value: l.humanHandover },
    { label: "Handover inbox with New, In progress and Resolved", value: l.enquiryManagement },
    { label: "Reporting on what the AI handled", value: l.reporting },
    { label: "Conversation history", value: l.historyDays === null ? t("Everything") : t("Last {n} days", { n: l.historyDays }) },
    { label: "WhatsApp receptionist", value: l.whatsapp || "soon" },
    { label: "Phone receptionist", value: l.phone || "soon" },
  ];
}

/** One plain sentence about where the subscription stands. Never claims a payment we haven't recorded. */
function statusLine(a: Access, t: Translate, locale: string): string {
  const until = (d: Date | null) => (d ? formatDate(d.toISOString(), locale) : null);
  const used = { used: a.trialConversationsUsed ?? 0, allowance: trialAllowance(a.plan) };
  switch (a.status) {
    case "onboarding":
      return t("Choose a package below to switch your receptionist on for customers.");
    case "trialing":
      return a.trialEnd
        ? t("Trial until {date}. {used} of {allowance} trial conversations used.", { date: until(a.trialEnd)!, ...used })
        : t("Trial. {used} of {allowance} trial conversations used.", used);
    case "active":
      if (a.complimentary)
        return a.periodEnd ? t("Complimentary access from {brand} until {date}.", { brand: BRAND.name, date: until(a.periodEnd)! }) : t("Complimentary access from {brand}.", { brand: BRAND.name });
      if (a.provider === "manual")
        return a.periodEnd ? t("Set up for you by {brand}, until {date}.", { brand: BRAND.name, date: until(a.periodEnd)! }) : t("Set up for you by {brand}.", { brand: BRAND.name });
      if (a.provider === "whop") return a.periodEnd ? t("Paid through Whop. Next renewal {date}.", { date: until(a.periodEnd)! }) : t("Paid through Whop.");
      return t("Active.");
    case "past_due":
      return a.provider === "whop"
        ? t("Your last payment didn't go through. Update your card in your Whop account. The receptionist switches back on as soon as Whop confirms the payment.")
        : t("Your last payment didn't go through. Contact {brand} to sort it out.", { brand: BRAND.name });
    case "cancelled":
      return a.periodEnd
        ? t("Cancelled. Everything keeps working until {date}.", { date: until(a.periodEnd)! })
        : t("Cancelled. Everything keeps working until the end of your paid period.");
    case "expired":
      return t("Your subscription has ended. Choose a package below to switch the receptionist back on.");
  }
}

export default async function PackagePage() {
  // Always open, whatever the status: billing, subscription details and billing history.
  const { supabase, business, user, access, support } = await requireArea("package");
  const { plan, canUseAi } = access;
  const { t, lang, locale } = await getDashT();
  // Saudi shops buy Zagency once, in person; the monthly packages and Whop checkout are for UK shops.
  const saudi = (business.country ?? "GB") === "SA";
  const siteT = translator(lang);
  const limits = canUseAi ? access.limits : limitsFor(plan);

  const [history, whop, usage] = await Promise.all([
    supabase
      .from("subscription_events")
      .select("id, event_type, plan_id, amount_pence, currency, period_end, occurred_at")
      .eq("business_id", business.id)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50),
    access.provider === "whop"
      ? supabase.from("whop_memberships").select("manage_url").eq("business_id", business.id).not("manage_url", "is", null).order("updated_at", { ascending: false }).limit(1)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .gte("created_at", startOfMonthInLondon().toISOString()),
  ]);
  if (history.error) throw new Error(history.error.message);
  if (usage.error) throw new Error(usage.error.message);

  const events = (history.data ?? []) as EventRow[];
  const payments = events.filter((e) => e.event_type === "payment_succeeded" || e.event_type === "payment_failed");
  const manageUrl = ((whop.data ?? []) as Array<{ manage_url: string | null }>)[0]?.manage_url ?? null;
  const used = usage.count ?? 0;
  const allowance = limits.monthlyConversations;
  const pct = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;

  return (
    <>
      <PageHeader title={t("Package")} description={t("Your subscription, what it includes, and your billing history.")} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <Panel>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="type-display text-[26px] text-chalk">{plan ? planName(plan) : t("No package yet")}</h2>
              <Badge tone={STATUS_TONE[access.status]}>{t(STATUS_LABEL[access.status])}</Badge>
              {access.complimentary ? <Badge tone="steel">{t("Complimentary")}</Badge> : null}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-soft">{statusLine(access, t, locale)}</p>
            {manageUrl && !support ? (
              <a href={manageUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] text-brass hover:underline">
                {t("Manage or cancel on Whop")}
              </a>
            ) : null}

            <ul className="mt-6 divide-y divide-line border-t border-line">
              {includedRows(limits, t).map((r) => (
                <li key={r.label} className="flex items-center gap-3 py-3 text-sm">
                  {r.value === true || (typeof r.value === "string" && r.value !== "soon") ? (
                    <Check className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
                  ) : r.value === "soon" ? (
                    <Clock className="h-4 w-4 shrink-0 text-mute" aria-hidden="true" />
                  ) : (
                    <Minus className="h-4 w-4 shrink-0 text-line-strong" aria-hidden="true" />
                  )}
                  <span className={cn("flex-1", r.value === false || r.value === "soon" ? "text-mute" : "text-soft")}>{t(r.label)}</span>
                  <span className="shrink-0 text-xs text-mute">
                    {r.value === "soon" ? t("Coming soon") : r.value === false ? (plan ? t("Growth and Complete") : t("With a package")) : typeof r.value === "string" ? r.value : t("Included")}
                  </span>
                </li>
              ))}
            </ul>
            {plan && !canUseAi ? (
              <p className="mt-4 text-[13px] leading-relaxed text-mute">{t("This is what {plan} includes. It switches back on when your subscription is active.", { plan: planName(plan) })}</p>
            ) : null}
          </Panel>

          <Panel
            title={t("Billing history")}
            description={t("Payments and every change to your subscription. Kept even if your subscription ends.")}
            bodyClassName={events.length ? "p-0 sm:p-0" : undefined}
          >
            {events.length === 0 ? (
              <p className="text-sm text-mute">{t("Nothing yet.")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {events.map((e) => {
                  const money = formatMoney(e.amount_pence, e.currency);
                  return (
                    <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:px-6">
                      <span className={cn("font-medium", e.event_type === "payment_failed" || e.event_type === "past_due" ? "text-ember" : "text-chalk")}>
                        {t(eventLabel(e.event_type))}
                        {e.plan_id && e.event_type !== "created" ? <span className="font-normal text-mute">, {planName(e.plan_id as PlanId)}</span> : null}
                      </span>
                      <span className="flex items-baseline gap-3 text-xs text-mute">
                        {money ? <span className="tnum text-[13px] text-soft">{money}</span> : null}
                        {formatDate(e.occurred_at, locale)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {payments.length === 0 && events.length > 0 ? (
              <p className="border-t border-line px-5 py-3 text-xs text-mute sm:px-6">{t("No payments recorded yet.")}</p>
            ) : null}
          </Panel>
        </div>

        <aside className="space-y-8">
          <Panel title={t("This month")}>
            <p className="type-display tnum text-[36px] text-chalk">{used.toLocaleString(locale)}</p>
            <p className="text-[13px] text-mute">
              {canUseAi && plan
                ? t("conversations since the 1st, of {n} included", { n: allowance.toLocaleString(locale) })
                : t("conversations since the 1st")}
            </p>
            {canUseAi && plan ? (
              <>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-graphite" role="img" aria-label={t("{pct}% of this month's allowance used", { pct })}>
                  <div className={cn("h-full rounded-full", pct >= 100 ? "bg-ember" : "bg-brass")} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-mute">
                  {access.status === "trialing"
                    ? t("During a trial, new conversations stop at the trial limit.")
                    : t("Customers are never cut off. Additional usage charges may apply if you go well over.")}
                </p>
              </>
            ) : null}
          </Panel>

          {saudi ? null : (
          <Panel title={t("Paying for your package")}>
            <p className="text-sm leading-relaxed text-soft">
              {t("Check out on Whop with this email, the one used here:")}{" "}
              <span className="break-all font-medium text-chalk">{support ? t("the owner's email") : user.email}</span>.{" "}
              {t("That's how your payment finds your shop, and your package then switches on automatically once Whop confirms it.")}
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-mute">
              {t("Paid with a different email?")}{" "}
              {BRAND.supportEmail ? (
                <>
                  {t("Email us and we'll link it for you:")}{" "}
                  <a href={`mailto:${BRAND.supportEmail}`} className="text-brass hover:underline">
                    {BRAND.supportEmail}
                  </a>
                </>
              ) : (
                t("Message us through Whop and we'll link it for you.")
              )}
            </p>
          </Panel>
          )}
        </aside>
      </div>

      {saudi ? null : (
        <>
          <h2 className="type-display mt-14 text-[22px] text-chalk">{canUseAi ? t("Change package") : t("Choose a package")}</h2>
          <div className="mt-5 grid gap-5 xl:grid-cols-3">
            {PLANS.map((p) => (
              <PlanCard key={p.id} plan={p} current={canUseAi && p.id === plan} t={siteT} />
            ))}
          </div>
          <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-mute">{siteT(PRICING_NOTE)}</p>
        </>
      )}
    </>
  );
}
