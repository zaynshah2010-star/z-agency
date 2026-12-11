"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { parseReason } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { SUPPORT_COOKIE } from "@/lib/auth/context";
import { endOfDayInLondon } from "@/lib/time";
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

const PLAN_VALUES = ["starter", "growth", "complete"];
const SUBSCRIPTION_OPS = ["trial", "activate", "complimentary", "revoke"] as const;
type SubscriptionOp = (typeof SUBSCRIPTION_OPS)[number];

/**
 * Super Admin subscription changes: start or change a trial, activate, give complimentary access, or end
 * access. The database function checks the admin role again, validates the dates, writes the subscription
 * history and the audit log. A shop can never reach these.
 */
export async function manageSubscription(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  const op = fd.get("op");
  if (!isUuid(id)) return failure("Unknown shop.");
  if (typeof op !== "string" || !SUBSCRIPTION_OPS.includes(op as SubscriptionOp)) return failure("Choose what to do.");
  const r = parseReason(fd.get("reason"), 5);
  if (!r.ok) return failure(r.error);

  if (op === "revoke") {
    const { error } = await supabase.rpc("admin_revoke_subscription", { p_business_id: id, p_reason: r.value });
    if (error) return failure(dbMessage(error));
    revalidatePath("/admin", "layout");
    return success();
  }

  const plan = fd.get("plan");
  if (typeof plan !== "string" || !PLAN_VALUES.includes(plan)) return failure("Choose a package.");
  const rawDate = fd.get("until");
  const date = typeof rawDate === "string" && rawDate.trim() ? endOfDayInLondon(rawDate.trim()) : null;
  if (typeof rawDate === "string" && rawDate.trim() && !date) return failure("Enter a valid date.");
  if (op === "trial" && !date) return failure("Choose when the trial ends.");
  const until = date ? date.toISOString() : null;

  const { error } =
    op === "trial"
      ? await supabase.rpc("admin_set_trial", { p_business_id: id, p_plan: plan, p_trial_end: until, p_reason: r.value })
      : op === "activate"
        ? await supabase.rpc("admin_activate_subscription", { p_business_id: id, p_plan: plan, p_until: until, p_reason: r.value })
        : await supabase.rpc("admin_grant_complimentary", { p_business_id: id, p_plan: plan, p_until: until, p_reason: r.value });
  if (error) return failure(dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}

/** Link a shop to its WhatsApp number (Meta phone number ID), or unlink it with an empty value. */
export async function setWhatsAppNumber(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  if (!isUuid(id)) return failure("Unknown shop.");
  const r = parseReason(fd.get("reason"), 5);
  if (!r.ok) return failure(r.error);
  const raw = String(fd.get("phone_number_id") ?? "").replace(/\s+/g, "");
  if (raw && !/^[0-9]{5,30}$/.test(raw)) return failure("Paste the Phone number ID from Meta's API Setup page (digits only).");
  const { error } = await supabase.rpc("admin_set_whatsapp_number", { p_business_id: id, p_phone_number_id: raw || null, p_reason: r.value });
  if (error) return failure(dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}

/** Link a shop to the Twilio number that answers its calls (international format), or unlink it. */
export async function setVoiceNumber(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  if (!isUuid(id)) return failure("Unknown shop.");
  const r = parseReason(fd.get("reason"), 5);
  if (!r.ok) return failure(r.error);
  const raw = String(fd.get("number") ?? "").replace(/[\s()-]/g, "");
  if (raw && !/^\+[1-9][0-9]{6,14}$/.test(raw)) return failure("Enter the number in international format, for example +447700900123.");
  const { error } = await supabase.rpc("admin_set_voice_number", { p_business_id: id, p_number: raw || null, p_reason: r.value });
  if (error) return failure(dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}

/**
 * Open a shop's dashboard read-only. Needs support access already open (reason, 30 minutes, logged and shown
 * to the owner). The cookie only selects the shop; the database decides what the admin can read.
 */
export async function enterSupportView(fd: FormData): Promise<void> {
  const { supabase } = await requireAdmin();
  const id = fd.get("id");
  if (!isUuid(id)) return;
  const { data } = await supabase.rpc("admin_support_access_expiry", { p_business_id: id });
  const expires = typeof data === "string" ? new Date(data) : null;
  if (!expires || expires.getTime() <= Date.now()) redirect(`/admin/businesses/${id}`);
  (await cookies()).set(SUPPORT_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  redirect("/dashboard");
}

export async function exitSupportView(): Promise<void> {
  (await cookies()).delete(SUPPORT_COOKIE);
  redirect("/admin");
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

  const { error } = await supabase.rpc("admin_link_whop_membership", {
    p_membership_row_id: id,
    p_business_id: business || null,
    p_reason: r.value,
  });
  if (error) return failure(error.code === "P0002" ? error.message : dbMessage(error));
  revalidatePath("/admin", "layout");
  return success();
}
