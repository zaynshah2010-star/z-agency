import type { SupabaseClient } from "@supabase/supabase-js";
import { limitsFor, PLANS, type PlanId, type PlanLimits } from "../pricing";

/** What a shop's package lets it do, resolved by the database function business_plan(). */
export interface Entitlement {
  plan: PlanId | null;
  /** "whop": paid through Whop. "manual": set by a Super Admin. */
  source: "whop" | "manual" | null;
  limits: PlanLimits;
}

const PLAN_IDS = PLANS.map((p) => p.id);

export function toEntitlement(row: { plan?: unknown; source?: unknown } | null | undefined): Entitlement {
  const plan = PLAN_IDS.includes(row?.plan as PlanId) ? (row!.plan as PlanId) : null;
  const source = plan && (row?.source === "whop" || row?.source === "manual") ? row.source : null;
  return { plan, source, limits: limitsFor(plan) };
}

/**
 * Works with the owner's session (RLS limits it to their own shop) or the service role.
 * Throws if the database can't be reached, so callers never fall back to a bigger package.
 */
export async function loadEntitlement(db: SupabaseClient, businessId: string): Promise<Entitlement> {
  const { data, error } = await db.rpc("business_plan", { p_business_id: businessId });
  if (error) throw new Error(`Could not load the package: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return toEntitlement(row as { plan?: unknown; source?: unknown } | null);
}

/** Oldest conversation the dashboard shows on this package, or null for full history. */
export function historyCutoff(limits: PlanLimits, now: Date = new Date()): Date | null {
  return limits.historyDays === null ? null : new Date(now.getTime() - limits.historyDays * 86_400_000);
}
