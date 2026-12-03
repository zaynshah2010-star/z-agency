"use server";

import { revalidatePath } from "next/cache";
import { failure, success, type ActionState } from "@/lib/action-state";
import { parseReason } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { isUuid } from "@/lib/utils";

/*
 * Super Admin actions. Each checks the admin role here AND inside the database function it calls,
 * and the database function writes the audit log entry in the same transaction.
 */

function dbMessage(error: { code?: string; message: string }): string {
  if (error.code === "42501") return "You don't have admin access.";
  if (error.code === "P0002") return "That shop no longer exists.";
  if (error.code === "22023") return error.message;
  return "Couldn't save. Check your connection and try again.";
}

export async function setShopStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  if (!isUuid(id)) return failure("Unknown shop.");
  const suspend = fd.get("suspend") === "true";

  let reason = "";
  if (suspend) {
    const r = parseReason(fd.get("reason"), 5);
    if (!r.ok) return failure(r.error);
    reason = r.value;
  }

  const { error } = await supabase.rpc("admin_set_shop_suspended", { p_business_id: id, p_suspended: suspend, p_reason: reason });
  if (error) return failure(dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}

export async function openSupportAccess(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  if (!isUuid(id)) return failure("Unknown shop.");
  const r = parseReason(fd.get("reason"), 10);
  if (!r.ok) return failure(r.error);

  const { error } = await supabase.rpc("admin_open_support_access", { p_business_id: id, p_reason: r.value });
  if (error) return failure(dbMessage(error));
  revalidatePath(`/admin/businesses/${id}`);
  return success();
}

const DEMO_STATUSES = ["new", "contacted", "closed"];

export async function setDemoRequestStatus(fd: FormData): Promise<void> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  const status = fd.get("status");
  if (!isUuid(id) || typeof status !== "string" || !DEMO_STATUSES.includes(status)) return;
  const { error } = await supabase.rpc("admin_set_demo_request_status", { p_id: id, p_status: status });
  if (error) throw new Error(`Could not update the request: ${error.message}`);
  revalidatePath("/admin/demo-requests");
}

const PLAN_VALUES = ["", "starter", "growth", "complete"];

/** Give a shop a package by hand (e.g. a trial or a test shop), or clear it to go back to Whop billing. */
export async function setShopPlan(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  const plan = fd.get("plan");
  if (!isUuid(id)) return failure("Unknown shop.");
  if (typeof plan !== "string" || !PLAN_VALUES.includes(plan)) return failure("Choose a package.");
  const r = parseReason(fd.get("reason"), 5);
  if (!r.ok) return failure(r.error);

  const { error } = await supabase.rpc("admin_set_shop_plan", { p_business_id: id, p_plan: plan || null, p_reason: r.value });
  if (error) return failure(dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}

/** Match a Whop payment to a shop by hand (when the emails differ), or unlink it. */
export async function linkSubscription(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  const business = fd.get("business_id");
  if (!isUuid(id)) return failure("Unknown payment.");
  if (business !== "" && !isUuid(business)) return failure("Choose a shop.");
  const r = parseReason(fd.get("reason"), 5);
  if (!r.ok) return failure(r.error);

  const { error } = await supabase.rpc("admin_link_subscription", {
    p_subscription_id: id,
    p_business_id: business || null,
    p_reason: r.value,
  });
  if (error) return failure(error.code === "P0002" ? error.message : dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}
