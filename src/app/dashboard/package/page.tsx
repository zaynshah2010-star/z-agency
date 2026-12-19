import { Check, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { STATUS_LABEL, STATUS_TONE, trialAllowance, type Access } from "@/lib/billing/access";
import { eventLabel, formatMoney } from "@/lib/billing/history";
import { BRAND } from "@/lib/brand";
import { PLAN_LIMITS } from "@/lib/pricing";
import { formatDate, startOfMonthInLondon } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getDashT } from "@/lib/i18n/dash-server";
import type { Translate } from "@/lib/i18n/translate";

export const metadata = { title: "Account" };

type EventRow = {
  id: number;
  event_type: string;
  amount_pence: number | null;
  currency: string | null;
  occurred_at: string;
};

/** Everything a live shop gets. Zagency is one product; nothing here depends on a package. */
function includedRows(): Array<{ label: string; soon: boolean }> {
  const l = PLAN_LIMITS.complete;
  return [
    { label: "Website receptionist (chat page and website chat)", soon: !l.websiteChat },
    { label: "Human handover: customers can ask for a person", soon: !l.humanHandover },
    { label: "Handover inbox with New, In progress and Resolved", soon: !l.enquiryManagement },
    { label: "Reporting on what the AI handled", soon: !l.reporting },
    { label: "Till, takings and end-of-day report", soon: false },
    { label: "Customer feedback with QR codes", soon: false },
    { label: "WhatsApp receptionist", soon: !l.whatsapp },
    { label: "Phone receptionist", soon: !l.phone },
  ];
}

/** One plain sentence about where the shop stands. Never claims a payment we haven't recorded. */
function statusLine(a: Access, t: Translate, locale: string): string {
  const until = (d: Date | null) => (d ? formatDate(d.toISOString(), locale) : null);
  const used = { used: a.trialConversationsUsed ?? 0, allowance: trialAllowance(a.plan) };
  switch (a.status) {
    case "onboarding":
      return t("Your receptionist isn't live yet. {brand} switches it on for your shop.", { brand: BRAND.name });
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
      return t("Your last payment didn't go through. Contact {brand} to sort it out.", { brand: BRAND.name });
    case "cancelled":
      return a.periodEnd
        ? t("Cancelled. Everything keeps working until {date}.", { date: until(a.periodEnd)! })
        : t("Cancelled. Everything keeps working until the end of your paid period.");
    case "expired":
      return t("Your Zagency service has ended. Contact {brand} to renew.", { brand: BRAND.name });
  }
}

export default async function AccountPage() {
  // Always open, whatever the status: status, what's included and billing history.
  const { supabase, business, access, support } = await requireArea("package");
  const { t, locale } = await getDashT();

  const [history, whop, usage] = await Promise.all([
    supabase
      .from("subscription_events")
      .select("id, event_type, amount_pence, currency, occurred_at")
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

  return (
    <>
      <PageHeader page="/dashboard/package" title={t("Account")} description={t("Whether your receptionist is live, what's included, and your billing history.")} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <Panel>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="type-display text-[26px] text-chalk">{BRAND.name}</h2>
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
              {includedRows().map((r) => (
                <li key={r.label} className="flex items-center gap-3 py-3 text-sm">
                  {r.soon ? <Clock className="h-4 w-4 shrink-0 text-mute" aria-hidden="true" /> : <Check className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />}
                  <span className={cn("flex-1", r.soon ? "text-mute" : "text-soft")}>{t(r.label)}</span>
                  <span className="shrink-0 text-xs text-mute">{r.soon ? t("Coming soon") : t("Included")}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title={t("Billing history")}
            description={t("Payments and every change to your account. Kept even if your service ends.")}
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
            <p className="text-[13px] text-mute">{t("conversations since the 1st")}</p>
            {access.status === "trialing" ? (
              <p className="mt-3 text-xs leading-relaxed text-mute">{t("During a trial, new conversations stop at the trial limit.")}</p>
            ) : null}
          </Panel>

          <Panel title={t("Questions about your account?")}>
            <p className="text-sm leading-relaxed text-soft">
              {BRAND.supportEmail ? (
                <>
                  {t("Email us and we'll help:")}{" "}
                  <a href={`mailto:${BRAND.supportEmail}`} className="break-all text-brass hover:underline">
                    {BRAND.supportEmail}
                  </a>
                </>
              ) : (
                t("Get in touch with the person who set up Zagency for your shop.")
              )}
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
