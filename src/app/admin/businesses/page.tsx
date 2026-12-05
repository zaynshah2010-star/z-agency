import { Search, Store } from "lucide-react";
import Link from "next/link";
import { ShopBadge } from "@/components/admin/shop-badge";
import { inputClass } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { loadShops, setupGaps, shopState, type ShopState } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { STATUS_LABEL } from "@/lib/billing/access";
import { planName } from "@/lib/pricing";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata = { title: "Barbershops" };

const FILTERS: Array<{ value: "all" | ShopState; label: string }> = [
  { value: "all", label: "All" },
  { value: "live", label: "Live" },
  { value: "unpaid", label: "No package" },
  { value: "off", label: "Assistant off" },
  { value: "paused", label: "Paused" },
];

export default async function AdminBusinessesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim().toLowerCase().slice(0, 100);
  const status = FILTERS.some((f) => f.value === params.status) ? (params.status as "all" | ShopState) : "all";

  const all = await loadShops(supabase);
  const shops = all.filter(
    (s) =>
      (status === "all" || shopState(s) === status) &&
      (!q || [s.name, s.slug, s.ownerEmail ?? "", s.address ?? ""].some((v) => v.toLowerCase().includes(q))),
  );
  const href = (st: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (st !== "all") p.set("status", st);
    const s = p.toString();
    return s ? `/admin/businesses?${s}` : "/admin/businesses";
  };

  return (
    <>
      <PageHeader title="Barbershops" description={`${all.length} ${all.length === 1 ? "shop" : "shops"} on the platform.`} />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <form action="/admin/businesses" className="relative w-full sm:max-w-xs" role="search">
          {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor="q" className="sr-only">
            Search shops
          </label>
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-mute" aria-hidden="true" />
          <input id="q" name="q" defaultValue={q} placeholder="Search name, email or town" className={cn(inputClass, "h-10 pl-9")} />
        </form>
        <nav className="flex flex-wrap gap-2" aria-label="Filter shops">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={href(f.value)}
              aria-current={status === f.value ? "page" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-[13px] transition-colors",
                status === f.value ? "border-brass/60 bg-brass/10 text-chalk" : "border-line-strong text-mute hover:text-chalk",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>

      <Panel bodyClassName="p-0 sm:p-0">
        {shops.length === 0 ? (
          <EmptyState icon={<Store className="h-7 w-7" />} title={all.length === 0 ? "No barbershops yet" : "No shops match"}>
            {all.length === 0 ? "Shops appear here as soon as customers sign up." : "Try a different search or filter."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            <li className="hidden grid-cols-[minmax(0,1.6fr)_120px_100px_110px_110px_100px] gap-4 px-6 py-3 text-xs text-mute lg:grid">
              <span>Shop</span>
              <span>Status</span>
              <span>Package</span>
              <span className="text-right">Chats (30 days)</span>
              <span className="text-right">Open handovers</span>
              <span className="text-right">Last active</span>
            </li>
            {shops.map((s) => {
              const gaps = setupGaps(s);
              return (
                <li key={s.id}>
                  <Link
                    href={`/admin/businesses/${s.id}`}
                    className="grid gap-2 px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6 lg:grid-cols-[minmax(0,1.6fr)_120px_100px_110px_110px_100px] lg:items-center lg:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-chalk">{s.name}</p>
                      <p className="truncate text-[13px] text-mute">
                        {s.ownerEmail ?? "Owner email unknown"}
                        {gaps.length ? <span className="ml-2 text-brass">Setting up</span> : null}
                      </p>
                    </div>
                    <span>
                      <ShopBadge state={shopState(s)} />
                    </span>
                    <span className={cn("text-sm", s.plan ? "text-soft" : "text-mute")}>
                      <span className="text-mute lg:hidden">Package: </span>
                      {s.plan ? planName(s.plan) : "None"}
                      {s.plan ? <span className="ml-1.5 text-mute">{STATUS_LABEL[s.status].toLowerCase()}</span> : null}
                      {s.overAllowance ? <span className="ml-1.5 text-ember">over</span> : null}
                    </span>
                    <span className="tnum text-sm text-soft lg:text-right">
                      <span className="text-mute lg:hidden">Chats (30 days): </span>
                      {s.conversations30d}
                    </span>
                    <span className={cn("tnum text-sm lg:text-right", s.openHandovers ? "text-brass" : "text-soft")}>
                      <span className="text-mute lg:hidden">Open handovers: </span>
                      {s.openHandovers}
                    </span>
                    <span className="text-xs text-mute lg:text-right">{s.lastActivity ? formatRelative(s.lastActivity) : "Never"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
