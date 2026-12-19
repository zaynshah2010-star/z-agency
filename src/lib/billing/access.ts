import type { SupabaseClient } from "@supabase/supabase-js";
import { NO_PLAN_LIMITS, PLAN_LIMITS, PLANS, TRIAL_LIMITS, type PlanId, type PlanLimits } from "../pricing";

/*
 * What a shop can do right now. The decision is made by the database function business_access(), which
 * applies any trial or billing period that has ended; this file only reads its answer and turns it into
 * the rules the dashboard and the chat API follow. Nothing here can grant access the database didn't.
 */

export const SUBSCRIPTION_STATUSES = ["onboarding", "trialing", "active", "past_due", "cancelled", "expired"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export type BillingProvider = "none" | "manual" | "whop" | "stripe";

export interface Access {
  status: SubscriptionStatus;
  plan: PlanId | null;
  provider: BillingProvider;
  complimentary: boolean;
  suspended: boolean;
  /** The receptionist may answer customers. */
  canUseAi: boolean;
  trialEnd: Date | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  /** New conversations since the trial began (trials only). */
  trialConversationsUsed: number | null;
  /** What the package includes. Everything is off while the AI can't be used. */
  limits: PlanLimits;
  /** Development only: a Super Admin testing every feature without a subscription. Never in production. */
  devBypass: boolean;
}

const PLAN_IDS = PLANS.map((p) => p.id);
const PROVIDERS: BillingProvider[] = ["none", "manual", "whop", "stripe"];

const date = (v: unknown): Date | null => {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** A business_access() row, or null when the caller can't see the shop (treated as no access). */
export function toAccess(row: Record<string, unknown> | null | undefined): Access {
  const status = SUBSCRIPTION_STATUSES.includes(row?.status as SubscriptionStatus) ? (row!.status as SubscriptionStatus) : "onboarding";
  const plan = PLAN_IDS.includes(row?.plan_id as PlanId) ? (row!.plan_id as PlanId) : null;
  const canUseAi = row?.can_use_ai === true && plan !== null;
  const used = row?.trial_conversations_used;
  return {
    status,
    plan,
    provider: PROVIDERS.includes(row?.billing_provider as BillingProvider) ? (row!.billing_provider as BillingProvider) : "none",
    complimentary: row?.complimentary === true,
    suspended: row?.suspended === true,
    canUseAi,
    trialEnd: date(row?.trial_end),
    periodStart: date(row?.current_period_start),
    periodEnd: date(row?.current_period_end),
    cancelAtPeriodEnd: row?.cancel_at_period_end === true,
    trialConversationsUsed: typeof used === "number" ? used : used == null ? null : Number(used) || 0,
    // Zagency is sold as one product now: a live shop gets every feature, whatever plan row it has.
    limits: canUseAi ? PLAN_LIMITS.complete : NO_PLAN_LIMITS,
    devBypass: false,
  };
}

/**
 * Works with the owner's session (RLS limits it to their own shop), a Super Admin's support session, or
 * the service role. Throws if the database can't be reached, so callers never fall back to more access.
 */
export async function loadAccess(db: SupabaseClient, businessId: string): Promise<Access> {
  const { data, error } = await db.rpc("business_access", { p_business_id: businessId });
  if (error) throw new Error(`Could not load the subscription: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return toAccess((row ?? null) as Record<string, unknown> | null);
}

/** Development only (see dev-bypass.ts): every feature of the biggest package, without a subscription. */
export function withDevBypass(access: Access): Access {
  return { ...access, canUseAi: true, plan: access.plan ?? "complete", limits: PLAN_LIMITS.complete, devBypass: true };
}

/** How many new conversations a trial allows. */
export function trialAllowance(plan: PlanId | null): number {
  if (!plan) return 0;
  return Math.min(TRIAL_LIMITS.maxConversations, PLAN_LIMITS[plan].monthlyConversations);
}

/** Whether the receptionist may start a new conversation for the public. */
export function canStartConversation(access: Access): { ok: true } | { ok: false; reason: "no_access" | "trial_limit" } {
  if (!access.canUseAi) return { ok: false, reason: "no_access" };
  if (access.devBypass) return { ok: true };
  if (access.status === "trialing" && (access.trialConversationsUsed ?? 0) >= trialAllowance(access.plan)) {
    return { ok: false, reason: "trial_limit" };
  }
  return { ok: true };
}

/* ---------- dashboard areas ---------- */

export type DashboardArea = "overview" | "business" | "services" | "faqs" | "ai_settings" | "conversations" | "handovers" | "takings" | "package";

export const AREA_HREF: Record<DashboardArea, string> = {
  overview: "/dashboard",
  conversations: "/dashboard/conversations",
  handovers: "/dashboard/handovers",
  takings: "/dashboard/takings",
  business: "/dashboard/business",
  services: "/dashboard/services",
  faqs: "/dashboard/faqs",
  ai_settings: "/dashboard/settings",
  package: "/dashboard/package",
};

/**
 * Which parts of the dashboard each status opens. Package (billing, subscription and billing history),
 * business details and the overview are always open, so a shop can always see and fix its billing.
 */
const AREAS: Record<SubscriptionStatus, DashboardArea[]> = {
  onboarding: ["overview", "business", "services", "faqs", "ai_settings", "package"],
  trialing: ["overview", "business", "services", "faqs", "ai_settings", "conversations", "handovers", "takings", "package"],
  active: ["overview", "business", "services", "faqs", "ai_settings", "conversations", "handovers", "takings", "package"],
  cancelled: ["overview", "business", "services", "faqs", "ai_settings", "conversations", "handovers", "takings", "package"],
  past_due: ["overview", "business", "package"],
  expired: ["overview", "business", "package"],
};

export function areaAllowed(access: Pick<Access, "status" | "devBypass">, area: DashboardArea): boolean {
  return access.devBypass || AREAS[access.status].includes(area);
}

export function lockedHrefs(access: Pick<Access, "status" | "devBypass">): string[] {
  return (Object.keys(AREA_HREF) as DashboardArea[]).filter((a) => !areaAllowed(access, a)).map((a) => AREA_HREF[a]);
}

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  onboarding: "Not started",
  trialing: "Trial",
  active: "Active",
  past_due: "Payment failed",
  cancelled: "Cancelled",
  expired: "Ended",
};

export const STATUS_TONE: Record<SubscriptionStatus, "sage" | "brass" | "ember" | "steel"> = {
  onboarding: "steel",
  trialing: "brass",
  active: "sage",
  past_due: "ember",
  cancelled: "brass",
  expired: "ember",
};

/** Oldest conversation the dashboard shows on this package, or null for full history. */
export function historyCutoff(limits: PlanLimits, now: Date = new Date()): Date | null {
  return limits.historyDays === null ? null : new Date(now.getTime() - limits.historyDays * 86_400_000);
}

export function daysLeft(until: Date | null, now: Date = new Date()): number | null {
  if (!until) return null;
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 86_400_000));
}
