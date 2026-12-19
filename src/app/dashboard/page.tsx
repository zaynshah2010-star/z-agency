import { BellRing, Bot, CalendarDays, Circle, CircleCheck, LifeBuoy, MessageCircle, MessagesSquare, Sun } from "lucide-react";
import Link from "next/link";
import { Badge, HandoverStatusBadge } from "@/components/ui/badge";
import { CopyField } from "@/components/ui/copy-button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { HANDOVER_REASON_LABELS } from "@/lib/ai/types";
import { PlanLock } from "@/components/dashboard/plan-lock";
import { getOwnerContext, getShopAccess } from "@/lib/auth/context";
import { areaAllowed } from "@/lib/billing/access";
import type { ConversationRow, HandoverRow } from "@/lib/db/types";
import { getAppUrl } from "@/lib/env";
import { hasAnyHours, normalizeOpeningHours } from "@/lib/knowledge/format";
import { formatRelative, startOfMonthInLondon, startOfTodayInLondon } from "@/lib/time";
import { getDashT } from "@/lib/i18n/dash-server";

export default async function OverviewPage() {
  // No redirect here: without a shop, the layout shows the set-up form on this same page.
  const { supabase, business } = await getOwnerContext();
  if (!business) return null;
  const { t, locale } = await getDashT();
  const access = await getShopAccess();
  const { limits } = access;
  // Conversation previews only where the Conversations page itself is open.
  const showActivity = areaAllowed(access, "conversations");
  const bid = business.id;
  const today = startOfTodayInLondon().toISOString();
  const monthStart = startOfMonthInLondon().toISOString();
  const head = { count: "exact" as const, head: true };

  const [total, todayCount, monthCount, escalated, openHandovers, recent, handovers, services] = await Promise.all([
    supabase.from("conversations").select("id", head).eq("business_id", bid),
    supabase.from("conversations").select("id", head).eq("business_id", bid).gte("created_at", today),
    supabase.from("conversations").select("id", head).eq("business_id", bid).gte("created_at", monthStart),
    supabase.from("conversations").select("id", head).eq("business_id", bid).eq("escalated", true),
    supabase.from("handover_requests").select("id", head).eq("business_id", bid).neq("status", "resolved"),
    supabase
      .from("conversations")
      .select("id, customer_name, last_message_preview, last_message_at, escalated, status")
      .eq("business_id", bid)
      .order("last_message_at", { ascending: false })
      .limit(6),
    supabase
      .from("handover_requests")
      .select("id, conversation_id, reason, status, customer_name, created_at")
      .eq("business_id", bid)
      .neq("status", "resolved")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("services").select("id", head).eq("business_id", bid),
  ]);

  const failed = [total, todayCount, monthCount, escalated, openHandovers, recent, handovers, services].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);

  const totalCount = total.count ?? 0;
  const stats = [
    { label: t("All chats"), value: totalCount, hint: t("Since your shop was set up"), icon: MessageCircle, tint: "text-steel bg-steel/15" },
    { label: t("Today"), value: todayCount.count ?? 0, hint: t("Started since midnight"), icon: Sun, tint: "text-brass bg-brass/15" },
    ...(limits.reporting
      ? [
          { label: t("Answered by the assistant"), value: totalCount - (escalated.count ?? 0), hint: t("No person needed"), icon: Bot, tint: "text-sage bg-sage/15" },
          { label: t("Waiting for you"), value: openHandovers.count ?? 0, hint: t("Customers who need you"), icon: BellRing, tint: "text-ember bg-ember/15" },
        ]
      : [
          {
            label: t("This month"),
            value: monthCount.count ?? 0,
            hint: t("Since the 1st"),
            icon: CalendarDays,
            tint: "text-sage bg-sage/15",
          },
        ]),
  ];

  const hc = business.human_contact_phone || business.human_contact_email || business.phone;
  const checklist = [
    { done: (services.count ?? 0) > 0, label: t("Add your services and prices"), href: "/dashboard/services" },
    { done: hasAnyHours(normalizeOpeningHours(business.opening_hours)), label: t("Add your opening times"), href: "/dashboard/business" },
    { done: Boolean(business.booking_url), label: t("Add your booking link"), href: "/dashboard/business" },
    {
      done: Boolean(hc),
      label: limits.humanHandover ? t("Add a phone number or contact for handovers") : t("Add a phone number customers can call"),
      href: "/dashboard/business",
    },
    access.canUseAi
      ? { done: totalCount > 0, label: t("Send a test message from your chat page"), href: `/b/${business.slug}` }
      : { done: false, label: t("Ask Zagency to switch your receptionist on"), href: "/dashboard/package" },
  ];
  const remaining = checklist.filter((c) => !c.done).length;
  const chatUrl = `${getAppUrl()}/b/${business.slug}`;
  const recentRows = (recent.data ?? []) as Pick<ConversationRow, "id" | "customer_name" | "last_message_preview" | "last_message_at" | "escalated" | "status">[];
  const handoverRows = (handovers.data ?? []) as Pick<HandoverRow, "id" | "conversation_id" | "reason" | "status" | "customer_name" | "created_at">[];

  return (
    <>
      <PageHeader page="/dashboard" title={t("Home")} description={t("How your assistant is doing at {shop}.", { shop: business.business_name })} />

      {remaining > 0 ? (
        <Panel title={t("Finish setting up")} description={t("{n} of {total} steps left. The assistant only knows what you add here.", { n: remaining, total: checklist.length })} className="mb-8">
          <ol className="space-y-1">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="group flex items-center gap-3 rounded-[10px] px-2 py-2 transition-colors hover:bg-graphite">
                  {c.done ? (
                    <CircleCheck className="h-[18px] w-[18px] text-sage" aria-hidden="true" />
                  ) : (
                    <Circle className="h-[18px] w-[18px] text-line-strong group-hover:text-brass" aria-hidden="true" />
                  )}
                  <span className={c.done ? "text-sm text-mute line-through decoration-line-strong" : "text-sm text-chalk"}>{c.label}</span>
                  <span className="sr-only">{c.done ? t("(done)") : t("(to do)")}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line ${stats.length === 4 ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}>
        {stats.map((s) => (
          <div key={s.label} className="bg-charcoal px-5 py-5 last:odd:col-span-2 sm:px-6 sm:last:odd:col-span-1">
            <p className="flex items-center gap-2.5 text-[14px] text-mute">
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${s.tint}`} aria-hidden="true">
                <s.icon className="h-[18px] w-[18px]" />
              </span>
              {s.label}
            </p>
            <p className="type-display tnum mt-3 text-[36px] text-chalk">{s.value}</p>
            <p className="mt-1 text-xs text-mute">{s.hint}</p>
          </div>
        ))}
      </div>

      {showActivity ? (
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Panel
          title={t("Latest chats")}
          actions={
            <Link href="/dashboard/conversations" className="text-[13px] text-brass hover:underline">
              {t("View all")}
            </Link>
          }
          bodyClassName="p-0 sm:p-0"
        >
          {recentRows.length === 0 ? (
            <EmptyState icon={<MessagesSquare className="h-7 w-7" />} title={t("No chats yet")}>
              {t("Open your chat page and ask a question to see it appear here.")}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {recentRows.map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/conversations/${c.id}`} className="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium text-chalk">
                        {c.customer_name || t("Website visitor")}
                        {c.status === "needs_human" ? <Badge tone="brass">{t("Needs you")}</Badge> : null}
                      </p>
                      <p className="mt-1 truncate text-[13px] text-mute">{c.last_message_preview || t("No messages")}</p>
                    </div>
                    <span className="shrink-0 text-xs text-mute">{formatRelative(c.last_message_at, undefined, t, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={limits.enquiryManagement ? t("Waiting for you") : t("Needs you")}
          actions={
            limits.enquiryManagement ? (
              <Link href="/dashboard/handovers" className="text-[13px] text-brass hover:underline">
                {t("View all")}
              </Link>
            ) : undefined
          }
          bodyClassName="p-0 sm:p-0"
        >
          {!limits.enquiryManagement ? (
            <PlanLock title="Pass customers to your team" compact t={t}>
              {t("Once your receptionist is live, complaints, refunds and requests for a person show up here with the customer's contact details.")}
            </PlanLock>
          ) : handoverRows.length === 0 ? (
            <EmptyState icon={<LifeBuoy className="h-7 w-7" />} title={t("Nothing waiting")}>
              {t("Complaints, refunds and requests for a person will show up here.")}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {handoverRows.map((h) => (
                <li key={h.id}>
                  <Link href={`/dashboard/conversations/${h.conversation_id}`} className="block px-5 py-4 transition-colors hover:bg-graphite/50 sm:px-6">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-chalk">{t(HANDOVER_REASON_LABELS[h.reason])}</p>
                      <HandoverStatusBadge status={h.status} t={t} />
                    </div>
                    <p className="mt-1 text-[13px] text-mute">
                      {h.customer_name || t("Name not given yet")}, {formatRelative(h.created_at, undefined, t, locale)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      ) : null}

      <Panel title={t("Your chat page")} description={t("Share this link anywhere, like your Instagram bio or Google profile.")} className="mt-8">
        <CopyField value={chatUrl} label="Copy link" />
      </Panel>
    </>
  );
}
