import { CreditCard } from "lucide-react";
import Link from "next/link";
import { LinkSubscriptionForm } from "@/components/admin/admin-forms";
import { Badge } from "@/components/ui/badge";
import { CopyField } from "@/components/ui/copy-button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { ACCESS_STATUSES, loadShops, loadSubscriptions, type SubscriptionSummary } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { getAppUrl } from "@/lib/env";
import { planName } from "@/lib/pricing";
import { formatDateTime, formatRelative } from "@/lib/time";

export const metadata = { title: "Payments" };

const STATUS_TONE: Record<string, "sage" | "brass" | "ember" | "mute"> = {
  active: "sage",
  trialing: "sage",
  past_due: "brass",
  canceled: "mute",
  expired: "mute",
  completed: "mute",
};

function Row({ p, shops }: { p: SubscriptionSummary; shops: Array<{ id: string; name: string; ownerEmail: string | null }> }) {
  return (
    <li className="grid gap-3 px-5 py-4 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-start lg:gap-6">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-chalk">{p.email ?? "No email from Whop"}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-mute">
          <span className="text-soft">{planName(p.plan)}</span>
          <Badge tone={STATUS_TONE[p.status] ?? "mute"}>{p.status.replace("_", " ")}</Badge>
          {p.cancel_at_period_end ? <span>cancels at period end</span> : null}
        </p>
      </div>
      <div className="min-w-0 text-[13px]">
        {p.business_id ? (
          <>
            <Link href={`/admin/businesses/${p.business_id}`} className="text-chalk hover:underline">
              {p.business_name}
            </Link>
            <p className="text-mute">{p.linked_by === "admin" ? "Linked by an admin" : "Matched by email"}</p>
          </>
        ) : (
          <p className="text-brass">Not matched to a shop</p>
        )}
        <p className="mt-1 text-xs text-mute">
          {p.current_period_end ? `Period ends ${formatDateTime(p.current_period_end)}. ` : ""}Updated {formatRelative(p.updated_at)}
        </p>
      </div>
      <div className="lg:justify-self-end">
        <LinkSubscriptionForm id={p.id} shops={shops} currentShopId={p.business_id} />
      </div>
    </li>
  );
}

export default async function PaymentsPage() {
  const { supabase } = await requireAdmin();
  const [payments, shops] = await Promise.all([loadSubscriptions(supabase, 500), loadShops(supabase)]);
  const shopOptions = shops.map((s) => ({ id: s.id, name: s.name, ownerEmail: s.ownerEmail }));
  const waiting = payments.filter((p) => !p.business_id && ACCESS_STATUSES.includes(p.status));
  const rest = payments.filter((p) => !waiting.includes(p));
  const webhookReady = Boolean(process.env.WHOP_WEBHOOK_SECRET?.trim());

  return (
    <>
      <PageHeader
        title="Whop payments"
        description="Zagency memberships from Whop. Each one is matched to a shop by the owner's confirmed email; link any that didn't match. Linking one sets that shop's subscription from it."
      />

      <Panel
        title="Whop webhook"
        description={
          webhookReady
            ? "The signing secret is set, so this site accepts signed membership and payment events from Whop."
            : "Not set up yet: add WHOP_WEBHOOK_SECRET to your environment variables, then redeploy."
        }
        actions={webhookReady ? <Badge tone="sage">Secret set</Badge> : <Badge tone="brass">Needs setup</Badge>}
        className="mb-8"
      >
        <p className="mb-2 text-[13px] font-medium text-soft">
          Endpoint URL to paste into Whop → Developer → Webhooks. Events: membership activated, deactivated and cancel-at-period-end changed,
          payment succeeded and payment failed.
        </p>
        <CopyField value={`${getAppUrl()}/api/webhooks/whop`} label="Copy URL" />
      </Panel>

      {waiting.length > 0 ? (
        <Panel title="Waiting to be matched" description="Paid, but no shop has this email (or its owner hasn't confirmed their email yet)." className="mb-8" bodyClassName="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {waiting.map((p) => (
              <Row key={p.id} p={p} shops={shopOptions} />
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel title={waiting.length ? "Everything else" : "All payments"} bodyClassName="p-0 sm:p-0">
        {rest.length === 0 ? (
          <EmptyState icon={<CreditCard className="h-7 w-7" />} title="No payments yet">
            When someone buys a Zagency package on Whop, it appears here within a few seconds.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rest.map((p) => (
              <Row key={p.id} p={p} shops={shopOptions} />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
