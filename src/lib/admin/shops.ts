import type { SupabaseClient } from "@supabase/supabase-js";
import { SUBSCRIPTION_STATUSES, type BillingProvider, type SubscriptionStatus } from "../billing/access";
import { limitsFor, PLANS, type PlanId } from "../pricing";

/** One row per barbershop for Super Admin: details and usage counts, never message content. */
export interface ShopSummary {
  id: string;
  name: string;
  slug: string;
  ownerEmail: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  bookingUrl: string | null;
  hasHours: boolean;
  createdAt: string;
  suspended: boolean;
  suspendedAt: string | null;
  assistantOn: boolean;
  servicesCount: number;
  conversations30d: number;
  conversationsTotal: number;
  escalated30d: number;
  openHandovers: number;
  lastActivity: string | null;
  /** The subscription's package (kept after it ends, so you can see what they had). */
  plan: PlanId | null;
  /** Status in force now, with any ended trial or period applied. */
  status: SubscriptionStatus;
  provider: BillingProvider;
  complimentary: boolean;
  /** The receptionist can answer customers (decided by the database). */
  canUseAi: boolean;
  trialEnd: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  subscriptionUpdatedAt: string | null;
  conversationsMonth: number;
  overAllowance: boolean;
}

export type ShopState = "live" | "off" | "paused" | "unpaid";

export function shopState(s: Pick<ShopSummary, "suspended" | "assistantOn" | "canUseAi">): ShopState {
  if (s.suspended) return "paused";
  if (!s.canUseAi) return "unpaid";
  return s.assistantOn ? "live" : "off";
}

/** Over the package's fair-use allowance this month (never cut off; flagged for you). */
export function isOverAllowance(plan: PlanId | null, conversationsMonth: number): boolean {
  return plan !== null && conversationsMonth > limitsFor(plan).monthlyConversations;
}

export function setupGaps(s: Pick<ShopSummary, "servicesCount" | "hasHours" | "bookingUrl">): string[] {
  const gaps: string[] = [];
  if (s.servicesCount === 0) gaps.push("No services or prices");
  if (!s.hasHours) gaps.push("No opening times");
  if (!s.bookingUrl) gaps.push("No booking link");
  return gaps;
}

export function aiHandledPercent(conversations: number, escalated: number): number | null {
  if (conversations <= 0) return null;
  return Math.round(((conversations - escalated) / conversations) * 100);
}

type Row = {
  id: string;
  slug: string;
  business_name: string;
  owner_email: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  booking_url: string | null;
  has_hours: boolean;
  created_at: string;
  suspended: boolean;
  suspended_at: string | null;
  assistant_enabled: boolean;
  services_count: number | string;
  conversations_30d: number | string;
  conversations_total: number | string;
  escalated_30d: number | string;
  open_handovers: number | string;
  last_activity: string | null;
};

const n = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

type BillingRow = {
  business_id: string;
  plan_id: string | null;
  status: string | null;
  billing_provider: string | null;
  complimentary: boolean | null;
  can_use_ai: boolean | null;
  trial_end: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  updated_at: string | null;
  conversations_month: number | string;
};

const PROVIDERS: BillingProvider[] = ["none", "manual", "whop", "stripe"];

const PLAN_IDS = PLANS.map((p) => p.id);

/** Reads through admin_list_shops() and admin_shop_billing(), which refuse anyone who isn't a Super Admin. */
export async function loadShops(supabase: SupabaseClient): Promise<ShopSummary[]> {
  const [shops, billing] = await Promise.all([supabase.rpc("admin_list_shops"), supabase.rpc("admin_shop_billing")]);
  if (shops.error) throw new Error(`Could not load barbershops: ${shops.error.message}`);
  if (billing.error) throw new Error(`Could not load subscriptions: ${billing.error.message}`);
  const byShop = new Map(((billing.data ?? []) as BillingRow[]).map((b) => [b.business_id, b]));
  return ((shops.data ?? []) as Row[]).map((r) => {
    const b = byShop.get(r.id);
    const plan = PLAN_IDS.includes(b?.plan_id as PlanId) ? (b!.plan_id as PlanId) : null;
    const month = n(b?.conversations_month);
    const canUseAi = b?.can_use_ai === true;
    return {
      id: r.id,
      name: r.business_name,
      slug: r.slug,
      ownerEmail: r.owner_email,
      address: r.address,
      phone: r.phone,
      email: r.email,
      bookingUrl: r.booking_url,
      hasHours: r.has_hours,
      createdAt: r.created_at,
      suspended: r.suspended,
      suspendedAt: r.suspended_at,
      assistantOn: r.assistant_enabled,
      servicesCount: n(r.services_count),
      conversations30d: n(r.conversations_30d),
      conversationsTotal: n(r.conversations_total),
      escalated30d: n(r.escalated_30d),
      openHandovers: n(r.open_handovers),
      lastActivity: r.last_activity,
      plan,
      status: SUBSCRIPTION_STATUSES.includes(b?.status as SubscriptionStatus) ? (b!.status as SubscriptionStatus) : "onboarding",
      provider: PROVIDERS.includes(b?.billing_provider as BillingProvider) ? (b!.billing_provider as BillingProvider) : "none",
      complimentary: b?.complimentary === true,
      canUseAi,
      trialEnd: b?.trial_end ?? null,
      periodStart: b?.current_period_start ?? null,
      periodEnd: b?.current_period_end ?? null,
      cancelAtPeriodEnd: b?.cancel_at_period_end === true,
      subscriptionUpdatedAt: b?.updated_at ?? null,
      conversationsMonth: month,
      overAllowance: isOverAllowance(canUseAi ? plan : null, month),
    };
  });
}

export const AUDIT_LABELS: Record<string, string> = {
  "shop.paused": "Paused a shop",
  "shop.reactivated": "Reactivated a shop",
  "conversations.access_opened": "Opened conversation access",
  "conversation.viewed": "Read a conversation",
  "shop.plan_set": "Set a shop's package",
  "shop.plan_cleared": "Removed a manual package",
  "subscription.linked": "Linked a payment to a shop",
  "subscription.unlinked": "Unlinked a payment",
  "subscription.activated": "Activated a subscription",
  "subscription.complimentary_granted": "Gave complimentary access",
  "subscription.trial_started": "Started a trial",
  "subscription.trial_extended": "Changed a trial",
  "subscription.revoked": "Ended a subscription",
  "shop.whatsapp_linked": "Linked a WhatsApp number",
  "shop.whatsapp_unlinked": "Unlinked a WhatsApp number",
  "shop.phone_linked": "Linked a phone number",
  "shop.phone_unlinked": "Unlinked a phone number",
};

export interface SubscriptionEvent {
  id: number;
  occurred_at: string;
  event_type: string;
  from_status: SubscriptionStatus | null;
  to_status: SubscriptionStatus | null;
  plan_id: PlanId | null;
  amount_pence: number | null;
  currency: string | null;
  billing_provider: string | null;
  period_end: string | null;
  actor: "system" | "provider" | "admin";
  admin_email: string | null;
  reason: string | null;
}

/** A shop's subscription and billing history, through a function that refuses non-admins. */
export async function loadSubscriptionHistory(supabase: SupabaseClient, businessId: string, limit = 100): Promise<SubscriptionEvent[]> {
  const { data, error } = await supabase.rpc("admin_subscription_history", { p_business_id: businessId, p_limit: limit });
  if (error) throw new Error(`Could not load the subscription history: ${error.message}`);
  return (data ?? []) as SubscriptionEvent[];
}

export interface SubscriptionSummary {
  id: string;
  email: string | null;
  plan: PlanId;
  status: string;
  business_id: string | null;
  business_name: string | null;
  business_slug: string | null;
  linked_by: "email" | "admin" | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  whop_membership_id: string;
  created_at: string;
  updated_at: string;
}

/** Whop membership statuses that mean someone is paying (or trialling) right now. */
export const ACCESS_STATUSES = ["active", "trialing", "past_due"];

export async function loadSubscriptions(supabase: SupabaseClient, limit = 200): Promise<SubscriptionSummary[]> {
  const { data, error } = await supabase.rpc("admin_list_whop_memberships", { p_limit: limit });
  if (error) throw new Error(`Could not load payments: ${error.message}`);
  return (data ?? []) as SubscriptionSummary[];
}

export interface AuditEntry {
  id: number;
  created_at: string;
  admin_email: string | null;
  action: string;
  business_id: string | null;
  business_name: string | null;
  details: Record<string, unknown>;
}

export async function loadAudit(supabase: SupabaseClient, limit = 100): Promise<AuditEntry[]> {
  const { data, error } = await supabase.rpc("admin_audit_entries", { p_limit: limit });
  if (error) throw new Error(`Could not load the audit log: ${error.message}`);
  return (data ?? []) as AuditEntry[];
}

/** Admin-entered reasons: trimmed, length-checked. */
export function parseReason(value: FormDataEntryValue | null, min: number): { ok: true; value: string } | { ok: false; error: string } {
  const v = typeof value === "string" ? value.trim() : "";
  if (v.length < min) return { ok: false, error: `Write a reason of at least ${min} characters. It goes in the audit log.` };
  if (v.length > 500) return { ok: false, error: "Keep the reason under 500 characters." };
  return { ok: true, value: v };
}
