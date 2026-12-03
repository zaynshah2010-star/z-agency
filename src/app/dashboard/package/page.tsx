import { Check, Clock, Minus } from "lucide-react";
import { PlanCard } from "@/components/marketing/pricing-section";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/panel";
import { getOwnerEntitlement, requireBusiness } from "@/lib/auth/context";
import { BRAND } from "@/lib/brand";
import { planName, PLANS, PRICING_NOTE, type PlanLimits } from "@/lib/pricing";
import { formatDateTime, startOfMonthInLondon } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata = { title: "Package" };

type SubRow = {
  plan: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  manage_url: string | null;
};

const ACCESS = ["active", "trialing", "past_due"];

function includedRows(l: PlanLimits): Array<{ label: string; value: boolean | "soon" | string }> {
  return [
    { label: "Website receptionist (chat page and website chat)", value: l.websiteChat },
    { label: "Human handover: customers can ask for a person", value: l.humanHandover },
    { label: "Handover inbox with New, In progress and Resolved", value: l.enquiryManagement },
    { label: "Reporting on what the AI handled", value: l.reporting },
    { label: "Conversation history", value: l.historyDays === null ? "Everything" : `Last ${l.historyDays} days` },
    { label: "WhatsApp receptionist", value: l.whatsapp || "soon" },
    { label: "Phone receptionist", value: l.phone || "soon" },
  ];
}

export default async function PackagePage() {
  const { supabase, business, user } = await requireBusiness();
  const { plan, source, limits } = await getOwnerEntitlement();

  const [subs, usage] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("plan, status, current_period_end, cancel_at_period_end, manage_url")
      .eq("business_id", business.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("business_id", business.id)
      .gte("created_at", startOfMonthInLondon().toISOString()),
  ]);
  if (subs.error) throw new Error(subs.error.message);
  if (usage.error) throw new Error(usage.error.message);

  const sub = ((subs.data ?? []) as SubRow[]).find((s) => s.plan === plan && ACCESS.includes(s.status)) ?? null;
  const used = usage.count ?? 0;
  const allowance = limits.monthlyConversations;
  const pct = allowance > 0 ? Math.min(100, Math.round((used / allowance) * 100)) : 0;

  let billingLine = "";
  if (source === "manual") billingLine = `Set up for you by ${BRAND.name}.`;
  else if (sub?.status === "past_due") billingLine = "Your last payment didn't go through. Whop is retrying your card; update it in your Whop account to keep your package.";
  else if (sub?.current_period_end && sub.cancel_at_period_end) billingLine = `Cancelled. It stays active until ${formatDateTime(sub.current_period_end)}.`;
  else if (sub?.current_period_end) billingLine = `Paid through Whop. Renews ${formatDateTime(sub.current_period_end)}.`;
  else if (source === "whop") billingLine = "Paid through Whop.";

  return (
    <>
      <PageHeader title="Package" description="What your plan includes, this month's usage, and how to change it." />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="type-display text-[26px] text-chalk">{plan ? `${planName(plan)}` : "No package yet"}</h2>
            {plan ? <Badge tone="sage">Active</Badge> : <Badge tone="brass">Preview only</Badge>}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-soft">
            {plan
              ? billingLine
              : "Your receptionist is ready to test from your chat page, but customers can't use it until you choose a package."}
          </p>
          {sub?.manage_url ? (
            <a href={sub.manage_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] text-brass hover:underline">
              Manage or cancel on Whop
            </a>
          ) : null}

          <ul className="mt-6 divide-y divide-line border-t border-line">
            {includedRows(limits).map((r) => (
              <li key={r.label} className="flex items-center gap-3 py-3 text-sm">
                {r.value === true || (typeof r.value === "string" && r.value !== "soon") ? (
                  <Check className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
                ) : r.value === "soon" ? (
                  <Clock className="h-4 w-4 shrink-0 text-mute" aria-hidden="true" />
                ) : (
                  <Minus className="h-4 w-4 shrink-0 text-line-strong" aria-hidden="true" />
                )}
                <span className={cn("flex-1", r.value === false || r.value === "soon" ? "text-mute" : "text-soft")}>{r.label}</span>
                <span className="shrink-0 text-xs text-mute">
                  {r.value === "soon" ? "Coming soon" : r.value === false ? (plan ? "Growth and Complete" : "With a package") : typeof r.value === "string" ? r.value : "Included"}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <aside className="space-y-8">
          <Panel title="This month">
            <p className="type-display tnum text-[36px] text-chalk">{used.toLocaleString("en-GB")}</p>
            <p className="text-[13px] text-mute">
              {used === 1 ? "conversation" : "conversations"} since the 1st{plan ? `, of ${allowance.toLocaleString("en-GB")} included` : ""}
            </p>
            {plan ? (
              <>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-graphite" role="img" aria-label={`${pct}% of this month's allowance used`}>
                  <div className={cn("h-full rounded-full", pct >= 100 ? "bg-ember" : "bg-brass")} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-mute">
                  Customers are never cut off. Additional usage charges may apply if you go well over.
                </p>
              </>
            ) : null}
          </Panel>

          <Panel title="Paying for your package">
            <p className="text-sm leading-relaxed text-soft">
              Check out on Whop with <span className="break-all font-medium text-chalk">{user.email}</span>, the email you use here. That's how your
              payment finds your shop, and your package then switches on automatically.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-mute">
              Paid with a different email?{" "}
              {BRAND.supportEmail ? (
                <>
                  Email{" "}
                  <a href={`mailto:${BRAND.supportEmail}`} className="text-brass hover:underline">
                    {BRAND.supportEmail}
                  </a>{" "}
                  and we'll link it for you.
                </>
              ) : (
                "Message us through Whop and we'll link it for you."
              )}
            </p>
          </Panel>
        </aside>
      </div>

      <h2 className="type-display mt-14 text-[22px] text-chalk">{plan ? "Change package" : "Choose a package"}</h2>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        {PLANS.map((p) => (
          <PlanCard key={p.id} plan={p} current={p.id === plan} />
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-mute">{PRICING_NOTE}</p>
    </>
  );
}
