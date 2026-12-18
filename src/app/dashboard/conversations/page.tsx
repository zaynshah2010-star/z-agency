import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import { historyCutoff } from "@/lib/billing/access";
import type { ConversationRow } from "@/lib/db/types";
import { formatRelative } from "@/lib/time";
import { getDashT } from "@/lib/i18n/dash-server";

export const metadata = { title: "Conversations" };

const CHANNEL_LABEL = { web: "Website", whatsapp: "WhatsApp", phone: "Phone" } as const;
const PAGE_SIZE = 50;

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { supabase, business, access, allowed } = await requireArea("conversations");
  if (!allowed) return <AreaLocked title="Conversations" status={access.status} />;
  const { t, locale } = await getDashT();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const { limits } = access;
  const cutoff = historyCutoff(limits);

  let query = supabase
    .from("conversations")
    .select("id, customer_name, customer_contact, channel, status, escalated, message_count, last_message_preview, last_message_at", { count: "exact" })
    .eq("business_id", business.id);
  if (cutoff) query = query.gte("last_message_at", cutoff.toISOString());
  const { data, error, count } = await query.order("last_message_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as ConversationRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title={t("Conversations")}
        description={
          limits.historyDays === null
            ? t("Every chat your customers have had with the assistant, newest first.")
            : t("Chats from the last {n} days, newest first. Growth and Complete keep your full history.", { n: limits.historyDays })
        }
      />
      <Panel bodyClassName="p-0 sm:p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<MessagesSquare className="h-7 w-7" />} title={t("No conversations yet")}>
            {t("They'll appear here as soon as someone messages your shop.")}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/conversations/${c.id}`} className="grid gap-1 px-5 py-4 transition-colors hover:bg-graphite/50 sm:grid-cols-[200px_1fr_auto] sm:items-center sm:gap-6 sm:px-6">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-chalk">{c.customer_name || t("Website visitor")}</p>
                    <p className="truncate text-xs text-mute">{c.customer_contact || t(CHANNEL_LABEL[c.channel])}</p>
                  </div>
                  <p className="min-w-0 truncate text-[13.5px] text-soft">{c.last_message_preview || t("No messages")}</p>
                  <div className="flex items-center gap-3 sm:justify-end">
                    {c.status === "needs_human" ? (
                      <Badge tone="brass">{t("Needs you")}</Badge>
                    ) : c.escalated ? (
                      limits.humanHandover ? <Badge tone="sage">{t("Handed over")}</Badge> : <Badge>{t("Asked for a person")}</Badge>
                    ) : null}
                    <span className="text-xs text-mute">{formatRelative(c.last_message_at, undefined, t, locale)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {pages > 1 ? (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label={t("Pages")}>
          <span className="text-mute">
            {t("Page {page} of {pages}", { page, pages })}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={`?page=${page - 1}`} className="rounded-[10px] border border-line-strong px-3 py-1.5 text-soft hover:text-chalk">
                {t("Newer")}
              </Link>
            ) : null}
            {page < pages ? (
              <Link href={`?page=${page + 1}`} className="rounded-[10px] border border-line-strong px-3 py-1.5 text-soft hover:text-chalk">
                {t("Older")}
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </>
  );
}
