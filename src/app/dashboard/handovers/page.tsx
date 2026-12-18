import { LifeBuoy, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { HandoverStatusForm } from "@/components/dashboard/handover-status-form";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { HANDOVER_REASON_LABELS, HANDOVER_STATUS_LABELS, HANDOVER_STATUSES, type HandoverStatus } from "@/lib/ai/types";
import { requireArea } from "@/lib/auth/context";
import { AreaLocked, PlanLock } from "@/components/dashboard/plan-lock";
import type { HandoverRow } from "@/lib/db/types";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getDashT } from "@/lib/i18n/dash-server";

export const metadata = { title: "Handovers" };

type Filter = "open" | HandoverStatus | "all";
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "open", label: "Open" },
  ...HANDOVER_STATUSES.map((s) => ({ value: s as Filter, label: HANDOVER_STATUS_LABELS[s] })),
  { value: "all", label: "All" },
];

export default async function HandoversPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase, business, access, allowed } = await requireArea("handovers");
  if (!allowed) return <AreaLocked title="Handovers" status={access.status} />;
  const { limits } = access;
  const { t, locale } = await getDashT();
  if (!limits.enquiryManagement) {
    return (
      <>
        <PageHeader title={t("Handovers")} description={t("Complaints, refunds and requests for a person, passed from the receptionist to you.")} />
        <PlanLock title="Handovers come with Growth and Complete" t={t}>
          {t("On your package the receptionist gives customers your phone number or email when they need a person. With Growth, it logs the request here with their contact details, alerts you in Slack or Discord if you like, and lets you track each one to resolved.")}
        </PlanLock>
      </>
    );
  }
  const requested = (await searchParams).status;
  const filter: Filter = FILTERS.some((f) => f.value === requested) ? (requested as Filter) : "open";

  let query = supabase.from("handover_requests").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(100);
  if (filter === "open") query = query.neq("status", "resolved");
  else if (filter !== "all") query = query.eq("status", filter);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as HandoverRow[];

  return (
    <>
      <PageHeader
        title={t("Handovers")}
        description={t("Conversations the assistant passed to you: complaints, refunds, requests for a person and anything it couldn't answer.")}
      />

      <nav className="mb-6 flex flex-wrap gap-2" aria-label={t("Filter handovers")}>
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value === "open" ? "/dashboard/handovers" : `/dashboard/handovers?status=${f.value}`}
            aria-current={filter === f.value ? "page" : undefined}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-[13px] transition-colors",
              filter === f.value ? "border-brass/60 bg-brass/10 text-chalk" : "border-line-strong text-mute hover:text-chalk",
            )}
          >
            {t(f.label)}
          </Link>
        ))}
      </nav>

      <Panel bodyClassName="p-0 sm:p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<LifeBuoy className="h-7 w-7" />} title={filter === "open" ? t("Nothing waiting for you") : t("No handovers here")}>
            {t("When a customer needs a person, it'll appear here with their message and contact details.")}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((h) => (
              <li key={h.id} className="grid gap-4 px-5 py-5 sm:grid-cols-[1fr_auto] sm:items-start sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="text-[15px] font-medium text-chalk">{t(HANDOVER_REASON_LABELS[h.reason])}</p>
                    <span className="text-xs text-mute">{formatRelative(h.created_at, undefined, t, locale)}</span>
                  </div>
                  {h.details ? <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-soft">“{h.details}”</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
                    <span className="text-chalk">{h.customer_name || t("Name not given yet")}</span>
                    {h.customer_contact ? (
                      <a
                        href={h.customer_contact.includes("@") ? `mailto:${h.customer_contact}` : `tel:${h.customer_contact.replace(/[^\d+]/g, "")}`}
                        className="inline-flex items-center gap-1.5 text-brass hover:underline"
                      >
                        {h.customer_contact.includes("@") ? <Mail className="h-3.5 w-3.5" aria-hidden="true" /> : <Phone className="h-3.5 w-3.5" aria-hidden="true" />}
                        {h.customer_contact}
                      </a>
                    ) : (
                      <span className="text-mute">{t("No contact details yet")}</span>
                    )}
                    <Link href={`/dashboard/conversations/${h.conversation_id}`} className="text-mute underline-offset-2 hover:text-chalk hover:underline">
                      {t("Read conversation")}
                    </Link>
                  </div>
                </div>
                <HandoverStatusForm id={h.id} status={h.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
