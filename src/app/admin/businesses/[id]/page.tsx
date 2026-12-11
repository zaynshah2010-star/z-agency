import { ArrowLeft, CircleCheck, CircleDashed, ExternalLink, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShopStatusForm, SubscriptionForm, SupportAccessForm, SupportViewButton, VoiceNumberForm, WhatsAppNumberForm } from "@/components/admin/admin-forms";
import { ShopBadge } from "@/components/admin/shop-badge";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/panel";
import { aiHandledPercent, AUDIT_LABELS, loadAudit, loadShops, loadSubscriptionHistory, setupGaps, shopState } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { getAppUrl } from "@/lib/env";
import { daysLeft, STATUS_LABEL, STATUS_TONE, trialAllowance } from "@/lib/billing/access";
import { eventLabel, formatMoney, PROVIDER_LABEL } from "@/lib/billing/history";
import { limitsFor, planName, TRIAL_LIMITS } from "@/lib/pricing";
import { formatDate, formatDateTime, formatRelative } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata = { title: "Barbershop" };

type ConvoRow = {
  id: string;
  customer_name: string | null;
  status: string;
  escalated: boolean;
  message_count: number;
  last_message_preview: string | null;
  last_message_at: string;
};

export default async function AdminBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireAdmin();

  const [shops, audit, expiry, subHistory, whatsapp, voice] = await Promise.all([
    loadShops(supabase),
    loadAudit(supabase, 200),
    supabase.rpc("admin_support_access_expiry", { p_business_id: id }),
    loadSubscriptionHistory(supabase, id, 50),
    supabase.rpc("admin_whatsapp_number", { p_business_id: id }),
    supabase.rpc("admin_voice_number", { p_business_id: id }),
  ]);
  const voiceNumber = typeof voice.data === "string" ? voice.data : null;
  const whatsappNumberId = typeof whatsapp.data === "string" ? whatsapp.data : null;
  const s = shops.find((x) => x.id === id);
  if (!s) notFound();

  const accessUntil = (expiry.data as string | null) ?? null;
  let conversations: ConvoRow[] = [];
  if (accessUntil) {
    const { data, error } = await supabase.rpc("admin_list_conversations", { p_business_id: id });
    if (!error) conversations = (data ?? []) as ConvoRow[];
  }

  const pct = aiHandledPercent(s.conversations30d, s.escalated30d);
  const history = audit.filter((a) => a.business_id === id).slice(0, 8);
  const chatUrl = `${getAppUrl()}/b/${s.slug}`;
  const setup = [
    { label: "Services and prices", done: s.servicesCount > 0, detail: `${s.servicesCount} listed` },
    { label: "Opening times", done: s.hasHours },
    { label: "Booking link", done: Boolean(s.bookingUrl) },
    { label: "Assistant switched on", done: s.assistantOn },
  ];

  return (
    <>
      <Link href="/admin/businesses" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-chalk">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Barbershops
      </Link>
      <PageHeader
        title={s.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <ShopBadge state={shopState(s)} />
            <span>Joined {formatDateTime(s.createdAt)}</span>
            {setupGaps(s).length ? <Badge tone="brass">Setting up</Badge> : null}
          </span>
        }
        actions={
          !s.suspended ? (
            <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-graphite px-4 text-sm text-chalk hover:bg-smoke">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open chat page
            </a>
          ) : null
        }
      />

      <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
        {[
          ["Chats, last 30 days", String(s.conversations30d)],
          ["Handled by AI", pct === null ? "–" : `${pct}%`],
          ["Open handovers", String(s.openHandovers)],
          ["Last active", s.lastActivity ? formatRelative(s.lastActivity) : "Never"],
        ].map(([label, value]) => (
          <div key={label} className="bg-charcoal px-5 py-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="type-display tnum mt-2 text-[24px] text-chalk">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <Panel
            title="Support access"
            description="Their dashboard and customer conversations are locked by default. Opening them needs a reason, lasts 30 minutes, is read-only, and is logged and shown to the shop owner."
          >
            {accessUntil ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] text-sage">Access open until {formatDateTime(accessUntil)}. Each conversation you open is logged.</p>
                  <SupportViewButton id={id} />
                </div>
                {conversations.length === 0 ? (
                  <p className="text-sm text-mute">This shop has no conversations yet.</p>
                ) : (
                  <ul className="-mx-5 divide-y divide-line border-t border-line sm:-mx-6">
                    {conversations.map((c) => (
                      <li key={c.id}>
                        <Link href={`/admin/businesses/${id}/conversations/${c.id}`} className="flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-graphite/50 sm:px-6">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-chalk">{c.customer_name || "Website visitor"}</p>
                            <p className="truncate text-[13px] text-mute">{c.last_message_preview || "No messages"}</p>
                          </div>
                          {c.status === "needs_human" ? <Badge tone="brass">Needs a person</Badge> : null}
                          <span className="shrink-0 text-xs text-mute">{formatRelative(c.last_message_at)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <div className="space-y-5">
                <p className="flex items-center gap-2 text-sm text-soft">
                  <Lock className="h-4 w-4 text-mute" aria-hidden="true" />
                  {s.conversationsTotal} {s.conversationsTotal === 1 ? "conversation" : "conversations"}, contents hidden
                </p>
                <SupportAccessForm id={id} />
              </div>
            )}
          </Panel>

          <Panel title="Subscription history" description="Payments, status changes and admin changes, newest first. Reasons are only shown here." bodyClassName="p-0 sm:p-0">
            {subHistory.length === 0 ? (
              <p className="px-6 py-5 text-sm text-mute">Nothing yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {subHistory.map((e) => {
                  const money = formatMoney(e.amount_pence, e.currency);
                  return (
                    <li key={e.id} className="px-5 py-3.5 text-sm sm:px-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className={e.event_type === "payment_failed" || e.event_type === "past_due" ? "font-medium text-ember" : "font-medium text-chalk"}>
                          {eventLabel(e.event_type)}
                          {e.plan_id && e.event_type !== "created" ? <span className="font-normal text-mute">, {planName(e.plan_id)}</span> : null}
                          {money ? <span className="tnum ml-2 font-normal text-soft">{money}</span> : null}
                        </span>
                        <span className="text-xs text-mute">{formatDateTime(e.occurred_at)}</span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-mute">
                        {e.actor === "admin" ? e.admin_email ?? "Admin" : e.actor === "provider" ? PROVIDER_LABEL[e.billing_provider ?? ""] ?? "Payment provider" : "Automatic"}
                        {e.from_status && e.to_status && e.from_status !== e.to_status ? `, ${STATUS_LABEL[e.from_status]} to ${STATUS_LABEL[e.to_status]}` : ""}
                        {e.reason ? `: “${e.reason}”` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Admin history for this shop" bodyClassName="p-0 sm:p-0">
            {history.length === 0 ? (
              <p className="px-6 py-5 text-sm text-mute">No admin actions yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {history.map((a) => (
                  <li key={a.id} className="px-5 py-3.5 text-sm sm:px-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-chalk">{AUDIT_LABELS[a.action] ?? a.action}</span>
                      <span className="text-xs text-mute">{formatDateTime(a.created_at)}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-mute">
                      {a.admin_email}
                      {typeof a.details.reason === "string" ? `: “${a.details.reason}”` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="space-y-8">
          <Panel title="Subscription">
            <div className="space-y-4">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-chalk">
                  {s.plan ? planName(s.plan) : "No package"}
                  <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                  {s.complimentary ? <Badge tone="steel">Complimentary</Badge> : null}
                  {s.overAllowance ? <Badge tone="ember">Over allowance</Badge> : null}
                </p>
                <dl className="mt-3 space-y-1.5 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Receptionist for customers</dt>
                    <dd className={s.canUseAi ? "text-sage" : "text-soft"}>{s.canUseAi ? "On" : s.suspended ? "Off (paused)" : "Off"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Billed through</dt>
                    <dd className="text-soft">{PROVIDER_LABEL[s.provider]}</dd>
                  </div>
                  {s.status === "trialing" && s.trialEnd ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-mute">Trial ends</dt>
                      <dd className="text-soft">
                        {formatDate(s.trialEnd)} ({daysLeft(new Date(s.trialEnd))} days)
                      </dd>
                    </div>
                  ) : null}
                  {s.periodEnd && s.status !== "trialing" ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-mute">{s.status === "cancelled" ? "Access until" : s.provider === "whop" ? "Renews" : "Ends"}</dt>
                      <dd className="text-soft">{formatDate(s.periodEnd)}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Conversations this month</dt>
                    <dd className="tnum text-soft">
                      {s.conversationsMonth}
                      {s.canUseAi && s.plan && s.status !== "trialing" ? ` of ${limitsFor(s.plan).monthlyConversations.toLocaleString("en-GB")}` : ""}
                    </dd>
                  </div>
                  {s.status === "trialing" ? (
                    <div className="flex justify-between gap-3">
                      <dt className="text-mute">Trial limit</dt>
                      <dd className="tnum text-soft">{trialAllowance(s.plan)} new conversations</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
              <SubscriptionForm id={id} name={s.name} plan={s.plan} trialDays={TRIAL_LIMITS.defaultDays} maxTrialDays={TRIAL_LIMITS.maxDays} />
            </div>
          </Panel>

          <Panel
            title="WhatsApp"
            description={
              whatsappNumberId
                ? "Linked. Customers who message this number get the shop's receptionist."
                : "Not linked. Paste the Phone number ID of the shop's WhatsApp number from Meta."
            }
          >
            <WhatsAppNumberForm id={id} current={whatsappNumberId} />
          </Panel>

          <Panel
            title="Phone"
            description={voiceNumber ? "Linked. Calls to this number are answered by the shop's receptionist." : "Not linked. Add the Twilio number that should answer this shop's calls."}
          >
            <VoiceNumberForm id={id} current={voiceNumber} />
          </Panel>

          <Panel title="Account">
            <div className="space-y-4">
              {s.suspended ? (
                <p className="text-sm leading-relaxed text-soft">
                  Paused {s.suspendedAt ? formatRelative(s.suspendedAt) : ""}. The chat page and website chat are offline. The owner can still sign in and edit details.
                </p>
              ) : (
                <p className="text-sm leading-relaxed text-soft">Pausing takes the chat page and website chat offline straight away. The owner sees a notice in their dashboard.</p>
              )}
              <ShopStatusForm id={id} suspended={s.suspended} name={s.name} />
            </div>
          </Panel>

          <Panel title="Details">
            <dl className="space-y-3 text-sm">
              {[
                ["Owner", s.ownerEmail],
                ["Chat link", `/b/${s.slug}`],
                ["Address", s.address],
                ["Phone", s.phone],
                ["Booking link", s.bookingUrl],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-mute">{label}</dt>
                  <dd className="mt-0.5 break-words text-chalk">{value || "Not added"}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Setup">
            <ul className="space-y-2.5">
              {setup.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5 text-sm">
                  {item.done ? <CircleCheck className="h-4 w-4 text-sage" aria-hidden="true" /> : <CircleDashed className="h-4 w-4 text-mute" aria-hidden="true" />}
                  <span className={item.done ? "text-chalk" : "text-mute"}>{item.label}</span>
                  {item.detail && item.done ? <span className="ml-auto text-xs text-mute">{item.detail}</span> : null}
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}
