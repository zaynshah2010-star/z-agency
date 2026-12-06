import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanId } from "../pricing";
import type { SubscriptionStatus } from "./access";
import type { AdjustmentEvent, MembershipEvent, PaymentEvent } from "./whop";

/*
 * Subscription service layer: the only code that changes a subscription, and only after a payment
 * provider's webhook has been verified. Every function needs the service-role client and calls a database
 * function that nobody else can execute. Nothing a browser sends can reach these.
 *
 * Adding a payment provider (for example Stripe):
 * 1. A webhook route that verifies the provider's signature with its signing secret and refuses anything else.
 * 2. An adapter that turns each verified event into a BillingEvent. The shop is identified by the business id
 *    our server attached when it created the checkout (never by anything the customer typed).
 * 3. Call applyBillingEvent(). The database dedupes deliveries, ignores events older than one already applied,
 *    keeps complimentary access, and writes the subscription and billing history.
 * Whop is wired in already, through its own functions below, because Whop identifies shops by email.
 */

export type ProviderStatus = Exclude<SubscriptionStatus, "onboarding">;

/** A verified, normalised event from a payment provider. */
export interface BillingEvent {
  provider: "stripe";
  eventId: string;
  type: string;
  occurredAt: Date;
  businessId: string;
  /** The subscription as the provider now sees it, or null for a payment-only event. */
  subscription: {
    status: ProviderStatus;
    plan: PlanId;
    customerId: string | null;
    subscriptionId: string | null;
    periodStart: Date | null;
    periodEnd: Date | null;
    trialEnd: Date | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  payment: { id: string; succeeded: boolean; amountPence: number | null; currency: string | null } | null;
}

export type ApplyResult = "applied" | "unchanged" | "skipped" | "recorded" | "stale" | "duplicate";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** The arguments apply_billing_event() takes. Exported for tests. */
export function billingEventArgs(e: BillingEvent) {
  const s = e.subscription;
  return {
    p_provider: e.provider,
    p_event_id: e.eventId,
    p_event_type: e.type,
    p_occurred_at: e.occurredAt.toISOString(),
    p_business_id: e.businessId,
    p_status: s?.status ?? null,
    p_plan: s?.plan ?? null,
    p_customer_id: s?.customerId ?? null,
    p_subscription_id: s?.subscriptionId ?? null,
    p_period_start: iso(s?.periodStart),
    p_period_end: iso(s?.periodEnd),
    p_trial_end: iso(s?.trialEnd),
    p_cancel_at_period_end: s?.cancelAtPeriodEnd ?? false,
    p_payment_id: e.payment?.id ?? null,
    p_payment_succeeded: e.payment ? e.payment.succeeded : null,
    p_amount_pence: e.payment?.amountPence ?? null,
    p_currency: e.payment?.currency ?? null,
  };
}

/** For a provider that sends the business id (prepared for Stripe; no route calls this yet). */
export async function applyBillingEvent(db: SupabaseClient, e: BillingEvent): Promise<ApplyResult> {
  const { data, error } = await db.rpc("apply_billing_event", billingEventArgs(e));
  if (error) throw new Error(`Could not apply ${e.provider} event ${e.type}: ${error.message}`);
  return data as ApplyResult;
}

export function whopMembershipArgs(webhookId: string, e: MembershipEvent, email: string | null) {
  return {
    p_webhook_id: webhookId,
    p_event_type: e.type,
    p_event_at: e.occurredAt.toISOString(),
    p_membership_id: e.membershipId,
    p_product_id: e.productId,
    p_plan: e.plan,
    p_status: e.status,
    p_email: email,
    p_whop_user_id: e.userId,
    p_period_end: iso(e.currentPeriodEnd),
    p_cancel_at_period_end: e.cancelAtPeriodEnd,
    p_manage_url: e.manageUrl,
  };
}

export function whopPaymentArgs(webhookId: string, e: PaymentEvent) {
  return {
    p_webhook_id: webhookId,
    p_event_type: e.type,
    p_event_at: e.occurredAt.toISOString(),
    p_payment_id: e.paymentId,
    p_membership_id: e.membershipId,
    p_plan: e.plan,
    p_succeeded: e.succeeded,
    p_amount_pence: e.amountPence,
    p_currency: e.currency,
    p_billing_reason: e.billingReason,
  };
}

/** A Whop membership started, changed, was cancelled or ended. */
export async function recordWhopMembership(db: SupabaseClient, webhookId: string, e: MembershipEvent, email: string | null): Promise<string> {
  const { data, error } = await db.rpc("record_whop_membership", whopMembershipArgs(webhookId, e, email));
  if (error) throw new Error(`Could not record Whop membership: ${error.message}`);
  return String(data);
}

/** A Whop charge succeeded or failed. */
export async function recordWhopPayment(db: SupabaseClient, webhookId: string, e: PaymentEvent): Promise<string> {
  const { data, error } = await db.rpc("record_whop_payment", whopPaymentArgs(webhookId, e));
  if (error) throw new Error(`Could not record Whop payment: ${error.message}`);
  return String(data);
}

/** A Whop refund or dispute, added to the billing history of the shop that made the payment. */
export async function recordWhopAdjustment(db: SupabaseClient, webhookId: string, e: AdjustmentEvent): Promise<string> {
  const { data, error } = await db.rpc("record_whop_adjustment", {
    p_webhook_id: webhookId,
    p_event_type: e.type,
    p_event_at: e.occurredAt.toISOString(),
    p_kind: e.kind,
    p_object_id: e.id,
    p_status: e.status,
    p_payment_id: e.paymentId,
    p_membership_id: e.membershipId,
    p_amount_pence: e.amountPence,
    p_currency: e.currency,
  });
  if (error) throw new Error(`Could not record Whop ${e.kind}: ${error.message}`);
  return String(data);
}
