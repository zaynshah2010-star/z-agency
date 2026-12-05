import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { loadShops, type ShopSummary } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { STATUS_LABEL, STATUS_TONE, SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "@/lib/billing/access";
import { PROVIDER_LABEL } from "@/lib/billing/history";
import { planName } from "@/lib/pricing";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata = { title: "Subscriptions" };

function dateLine(s: ShopSummary): string {
  if (s.status === "trialing" && s.trialEnd) return `Trial ends ${formatDate(s.trialEnd)}`;
  if (s.status === "cancelled" && s.periodEnd) return `Access until ${formatDate(s.periodEnd)}`;
  if (s.status === "active" && s.periodEnd) return `${s.provider === "whop" ? "Renews" : "Ends"} ${formatDate(s.periodEnd)}`;
  if (s.subscriptionUpdatedAt) return `Updated ${formatDate(s.subscriptionUpdatedAt)}`;
  return "";
}

export default async function AdminSubscriptionsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireAdmin();
  const { status: rawStatus } = await searchParams;
  const filter = SUBSCRIPTION_STATUSES.includes(rawStatus as SubscriptionStatus) ? (rawStatus as SubscriptionStatus) : null;
  const shops = await loadShops(supabase);
  const counts = Object.fromEntries(SUBSCRIPTION_STATUSES.map((st) => [st, shops.filter((s) => s.status === st).length])) as Record<SubscriptionStatus, number>;
  const rows = shops.filter((s) => !filter || s.status === filter);

  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Every barbershop's subscription. Open a shop to start or change a trial, activate, give complimentary access, end access or see its history."
      />

      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filter by status">
        <Link
          href="/admin/subscriptions"
          className={cn("rounded-full border px-3 py-1 text-[13px]", !filter ? "border-brass/50 bg-brass/10 text-chalk" : "border-line text-mute hover:text-chalk")}
        >
          All <span className="tnum text-mute">{shops.length}</span>
        </Link>
        {SUBSCRIPTION_STATUSES.map((st) => (
          <Link
            key={st}
            href={`/admin/subscriptions?status=${st}`}
            className={cn("rounded-full border px-3 py-1 text-[13px]", filter === st ? "border-brass/50 bg-brass/10 text-chalk" : "border-line text-mute hover:text-chalk")}
          >
            {STATUS_LABEL[st]} <span className="tnum text-mute">{counts[st]}</span>
          </Link>
        ))}
      </nav>

      <Panel bodyClassName="p-0 sm:p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<BadgeCheck className="h-7 w-7" />} title="No shops here">
            {filter ? `No barbershop is ${STATUS_LABEL[filter].toLowerCase()} right now.` : "No barbershops yet."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/businesses/${s.id}`}
                  className="grid gap-2 px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-chalk">{s.name}</p>
                    <p className="truncate text-[13px] text-mute">{s.ownerEmail ?? "Owner email unknown"}</p>
                  </div>
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                    {s.complimentary ? <Badge tone="steel">Complimentary</Badge> : null}
                    {s.suspended ? <Badge tone="ember">Paused</Badge> : null}
                  </span>
                  <span className="text-sm text-soft">
                    <span className="text-mute lg:hidden">Package: </span>
                    {s.plan ? planName(s.plan) : "None"}
                    {s.provider !== "none" ? <span className="text-mute">, {PROVIDER_LABEL[s.provider]}</span> : null}
                  </span>
                  <span className="text-[13px] text-mute lg:text-right">{dateLine(s)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
