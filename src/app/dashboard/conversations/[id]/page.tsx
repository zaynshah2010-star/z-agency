import { ArrowLeft, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HandoverStatusForm } from "@/components/dashboard/handover-status-form";
import { HandoverStatusBadge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { HANDOVER_REASON_LABELS } from "@/lib/ai/types";
import { requireArea } from "@/lib/auth/context";
import { AreaLocked, PlanLock } from "@/components/dashboard/plan-lock";
import { historyCutoff } from "@/lib/billing/access";
import type { ConversationRow, HandoverRow, MessageRow } from "@/lib/db/types";
import { formatDateTime } from "@/lib/time";
import { cn, isUuid } from "@/lib/utils";
import { getDashT } from "@/lib/i18n/dash-server";

export const metadata = { title: "Conversation" };

function ContactLink({ value }: { value: string }) {
  const isEmail = value.includes("@");
  const href = isEmail ? `mailto:${value}` : `tel:${value.replace(/[^\d+]/g, "")}`;
  const Icon = isEmail ? Mail : Phone;
  return (
    <a href={href} className="inline-flex items-center gap-1.5 text-brass hover:underline">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {value}
    </a>
  );
}

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, business, access, allowed } = await requireArea("conversations");
  if (!allowed) return <AreaLocked title="Conversation" status={access.status} />;
  const { t, locale } = await getDashT();

  const [convo, messages, handovers] = await Promise.all([
    supabase.from("conversations").select("*").eq("id", id).eq("business_id", business.id).maybeSingle(),
    supabase.from("messages").select("*").eq("conversation_id", id).eq("business_id", business.id).order("created_at"),
    supabase.from("handover_requests").select("*").eq("conversation_id", id).eq("business_id", business.id).order("created_at", { ascending: false }),
  ]);
  const failed = [convo, messages, handovers].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  if (!convo.data) notFound();

  const c = convo.data as ConversationRow;
  const { limits } = access;
  const cutoff = historyCutoff(limits);
  if (cutoff && new Date(c.last_message_at) < cutoff) {
    return (
      <>
        <Link href="/dashboard/conversations" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-chalk">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t("Conversations")}
        </Link>
        <PlanLock title="This conversation is older than your history" t={t}>
          {t("Your package shows the last {n} days of conversations. Growth and Complete keep your full history.", { n: limits.historyDays ?? 0 })}
        </PlanLock>
      </>
    );
  }
  const msgs = (messages.data ?? []) as MessageRow[];
  const hs = (handovers.data ?? []) as HandoverRow[];

  return (
    <>
      <Link href="/dashboard/conversations" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-chalk">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {t("Conversations")}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <section aria-label={t("Messages")} className="rounded-2xl border border-line bg-charcoal">
          <header className="border-b border-line px-5 py-4 sm:px-6">
            <h1 className="type-display text-[22px] text-chalk">{c.customer_name || t("Website visitor")}</h1>
            <p className="mt-1 text-[13px] text-mute">{t("Started {date}", { date: formatDateTime(c.created_at, locale) })}</p>
          </header>
          <ol className="space-y-3 px-4 py-5 sm:px-6">
            {msgs.map((m) =>
              m.sender === "system" ? (
                <li key={m.id} className="py-1 text-center text-xs text-mute">
                  {m.message}
                </li>
              ) : (
                <li key={m.id} className={cn("flex flex-col", m.sender === "customer" ? "items-start" : "items-end")}>
                  <div
                    className={cn(
                      "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed",
                      m.sender === "customer" ? "rounded-es-md bg-graphite text-chalk" : "rounded-ee-md border border-brass/25 bg-brass/[0.07] text-chalk",
                    )}
                  >
                    {m.message}
                  </div>
                  <span className="mt-1 px-1 text-[11px] text-mute">
                    {m.sender === "customer" ? t("Customer") : m.sender === "staff" ? t("Staff") : t("Assistant")}, {formatDateTime(m.created_at, locale)}
                  </span>
                </li>
              ),
            )}
            {msgs.length === 0 ? <li className="py-10 text-center text-sm text-mute">{t("No messages saved.")}</li> : null}
          </ol>
        </section>

        <aside className="space-y-6">
          <Panel title={t("Customer")}>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-mute">{t("Name")}</dt>
                <dd className="mt-0.5 text-chalk">{c.customer_name || t("Not given")}</dd>
              </div>
              <div>
                <dt className="text-xs text-mute">{t("Contact")}</dt>
                <dd className="mt-0.5">{c.customer_contact ? <ContactLink value={c.customer_contact} /> : <span className="text-chalk">{t("Not given")}</span>}</dd>
              </div>
              <div>
                <dt className="text-xs text-mute">{t("Channel")}</dt>
                <dd className="mt-0.5 capitalize text-chalk">{c.channel === "web" ? t("Website chat") : c.channel === "whatsapp" ? t("WhatsApp") : t("Phone")}</dd>
              </div>
            </dl>
          </Panel>

          {hs.length > 0 && limits.enquiryManagement ? (
            <Panel title={t("Handover")}>
              <ul className="space-y-5">
                {hs.map((h) => (
                  <li key={h.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-chalk">{t(HANDOVER_REASON_LABELS[h.reason])}</p>
                      <HandoverStatusBadge status={h.status} t={t} />
                    </div>
                    <p className="text-xs text-mute">
                      {t("Raised {date}", { date: formatDateTime(h.created_at, locale) })}
                      {h.notified_at ? `. ${t("Alert sent.")}` : `. ${t("No alert sent.")}`}
                    </p>
                    <HandoverStatusForm id={h.id} status={h.status} />
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </aside>
      </div>
    </>
  );
}
