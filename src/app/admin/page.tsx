import { ScrollText, Store, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { ShopBadge } from "@/components/admin/shop-badge";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { ACCESS_STATUSES, aiHandledPercent, AUDIT_LABELS, loadAudit, loadShops, loadSubscriptions, setupGaps, shopState } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { formatRelative } from "@/lib/time";
import { currentPlan, formatBytes, usageMeters } from "@/lib/maintenance/usage";
import { VOICE_KEEP_DAYS } from "@/lib/maintenance/cleanup";

export const metadata = { title: "Super Admin" };

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();
  const [shops, audit, payments, usageRes] = await Promise.all([
    loadShops(supabase),
    loadAudit(supabase, 6),
    loadSubscriptions(supabase, 500),
    supabase.rpc("admin_storage_usage"),
  ]);
  const usageRow = (usageRes.data as { database_bytes: number; file_bytes: number; voice_notes: number }[] | null)?.[0] ?? null;
  const plan = currentPlan(process.env.SUPABASE_PLAN);
  const meters = usageRow ? usageMeters(Number(usageRow.database_bytes), Number(usageRow.file_bytes), plan) : null;
  const unmatched = payments.filter((p) => !p.business_id && ACCESS_STATUSES.includes(p.status)).length;

  const weekAgo = Date.now() - 7 * 864e5;
  const conv30 = shops.reduce((t, s) => t + s.conversations30d, 0);
  const esc30 = shops.reduce((t, s) => t + s.escalated30d, 0);
  const pct = aiHandledPercent(conv30, esc30);
  const stats = [
    { label: "Barbershops", value: String(shops.length), hint: `${shops.filter((s) => new Date(s.createdAt).getTime() > weekAgo).length} joined in the last 7 days` },
    {
      label: "Live now",
      value: String(shops.filter((s) => shopState(s) === "live").length),
      hint: `${shops.filter((s) => s.canUseAi && s.provider === "whop").length} paying through Whop, ${shops.filter((s) => s.status === "trialing").length} on a trial`,
    },
    { label: "Conversations", value: String(conv30), hint: "Last 30 days, all shops" },
    { label: "Handled by AI", value: pct === null ? "–" : `${pct}%`, hint: pct === null ? "No conversations yet" : "Last 30 days, no person needed" },
  ];

  const attention = shops
    .map((s) => {
      const reasons: string[] = [];
      if (s.suspended) reasons.push("Paused");
      if (s.openHandovers >= 3) reasons.push(`${s.openHandovers} open handovers`);
      if (s.overAllowance) reasons.push(`Over its fair-use allowance (${s.conversationsMonth} chats this month)`);
      if (s.status === "past_due") reasons.push("Payment failed");
      if (s.status === "trialing" && s.trialEnd && new Date(s.trialEnd).getTime() - Date.now() < 3 * 864e5) reasons.push("Trial ends within 3 days");
      const gaps = setupGaps(s);
      if (gaps.length) reasons.push(gaps.map((g, i) => (i ? g.charAt(0).toLowerCase() + g.slice(1) : g)).join(", "));
      return { s, reasons };
    })
    .filter((x) => x.reasons.length > 0)
    .slice(0, 6);

  return (
    <>
      <PageHeader title="Super Admin" description="Every barbershop on the platform. Conversation content stays private to each shop unless you open support access." />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-charcoal px-5 py-5 sm:px-6">
            <p className="text-[13px] text-mute">{s.label}</p>
            <p className="type-display tnum mt-3 text-[36px] text-chalk">{s.value}</p>
            <p className="mt-1 text-xs text-mute">{s.hint}</p>
          </div>
        ))}
      </div>

      {unmatched > 0 ? (
        <Link
          href="/admin/payments"
          className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-brass/40 bg-brass/[0.06] px-5 py-4 text-sm transition-colors hover:border-brass/60"
        >
          <span className="text-chalk">
            {unmatched} paid {unmatched === 1 ? "membership hasn't" : "memberships haven't"} been matched to a shop yet.
          </span>
          <span className="shrink-0 text-brass">Review payments</span>
        </Link>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Panel
          title="Newest barbershops"
          actions={
            <Link href="/admin/businesses" className="text-[13px] text-brass hover:underline">
              View all
            </Link>
          }
          bodyClassName="p-0 sm:p-0"
        >
          {shops.length === 0 ? (
            <EmptyState icon={<Store className="h-7 w-7" />} title="No barbershops yet">
              When a customer signs up and creates their shop, it appears here.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {shops.slice(0, 5).map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/businesses/${s.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-chalk">{s.name}</p>
                      <p className="truncate text-[13px] text-mute">{s.ownerEmail ?? "Owner email unknown"}</p>
                    </div>
                    <ShopBadge state={shopState(s)} />
                    <span className="w-20 shrink-0 text-right text-xs text-mute">{formatRelative(s.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Needs attention" description="Paused, unfinished setup, over allowance, or several open handovers." bodyClassName="p-0 sm:p-0">
          {attention.length === 0 ? (
            <EmptyState icon={<TriangleAlert className="h-7 w-7" />} title="Nothing needs attention">
              Shops with missing prices, hours or booking links will show up here.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {attention.map(({ s, reasons }) => (
                <li key={s.id}>
                  <Link href={`/admin/businesses/${s.id}`} className="block px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6">
                    <p className="text-sm font-medium text-chalk">{s.name}</p>
                    <p className="mt-0.5 text-[13px] text-mute">{reasons.join(". ")}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Recent admin activity"
        className="mt-8"
        actions={
          <Link href="/admin/audit" className="text-[13px] text-brass hover:underline">
            Full audit log
          </Link>
        }
        bodyClassName="p-0 sm:p-0"
      >
        {audit.length === 0 ? (
          <EmptyState icon={<ScrollText className="h-7 w-7" />} title="No admin actions yet">
            Pausing a shop or opening its conversations is recorded here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {audit.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3.5 text-sm sm:px-6">
                <span className="font-medium text-chalk">{AUDIT_LABELS[a.action] ?? a.action}</span>
                <span className="text-soft">{a.business_name ?? "Deleted shop"}</span>
                <span className="text-mute">{a.admin_email}</span>
                <span className="ml-auto text-xs text-mute">{formatRelative(a.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel
        title="Storage"
        description={`Supabase ${plan === "pro" ? "Pro" : "Free"} plan. Voice notes are deleted after ${VOICE_KEEP_DAYS} days; their text stays. A warning shows at 70%.`}
        className="mt-8"
      >
        {meters ? (
          <div className="grid gap-6 sm:grid-cols-2">
            {meters.map((m) => (
              <div key={m.label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-chalk">{m.label}</span>
                  <span className={`tnum ${m.warn ? "text-ember" : "text-mute"}`}>
                    {formatBytes(m.used)} of {formatBytes(m.limit)} · {Math.round(m.share * 100)}%
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-graphite" role="meter" aria-label={m.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m.share * 100)}>
                  <div className={`h-full rounded-full ${m.warn ? "bg-ember" : "bg-sage"}`} style={{ width: `${Math.min(100, Math.max(1, m.share * 100))}%` }} />
                </div>
                {m.warn ? <p className="mt-2 text-[13px] text-ember">Over 70%. Upgrade Supabase to Pro, then set SUPABASE_PLAN=pro in Vercel.</p> : null}
              </div>
            ))}
            <p className="text-xs text-mute sm:col-span-2">{usageRow?.voice_notes ?? 0} voice notes stored.</p>
          </div>
        ) : (
          <p className="text-sm text-mute">Couldn&apos;t read storage usage right now.</p>
        )}
      </Panel>
    </>
  );
}
