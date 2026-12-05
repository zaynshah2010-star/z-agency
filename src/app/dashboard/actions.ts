"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { HANDOVER_STATUSES, type HandoverStatus } from "@/lib/ai/types";
import type { DashboardArea } from "@/lib/billing/access";
import { ActionRefused, getOwnerContext, requireOwnerAction } from "@/lib/auth/context";
import { isUuid } from "@/lib/utils";
import {
  parseAiSettingsForm,
  parseBusinessForm,
  parseFaqForm,
  parseNewBusinessForm,
  parseServiceForm,
  parseStaffForm,
} from "@/lib/validation/dashboard";

/*
 * Every action re-checks the session, refuses the read-only support view and parts of the dashboard the
 * shop's subscription doesn't open, and scopes writes to the owner's business id. Row Level Security
 * enforces the ownership rule again in the database.
 */

/** The owner's shop for a form action, or the reason they can't make this change. */
async function owner(area: DashboardArea) {
  try {
    return { ok: true as const, ...(await requireOwnerAction(area)) };
  } catch (error) {
    if (error instanceof ActionRefused) return { ok: false as const, state: failure(error.message) };
    throw error;
  }
}

/** The owner's shop for a button action (no message to show), or null. */
async function ownerOrNull(area: DashboardArea) {
  const o = await owner(area);
  return o.ok ? o : null;
}

type DbError = { code?: string; message: string } | null;

function dbFailure(error: DbError): ActionState {
  if (error?.code === "23505") return failure("That chat link is already taken. Try another.");
  return failure("Couldn't save. Check your connection and try again.");
}

// ---------------------------------------------------------------- business

export async function createBusiness(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getOwnerContext();
  if (!ctx.user) redirect("/sign-in");
  if (ctx.business || ctx.support) redirect("/dashboard");

  const parsed = parseNewBusinessForm(fd);
  if (!parsed.ok) return failure(parsed.error);

  const { error } = await ctx.supabase.from("businesses").insert({ ...parsed.value, owner_id: ctx.user.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function updateBusiness(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("business");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const parsed = parseBusinessForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { error } = await supabase.from("businesses").update(parsed.value).eq("id", business.id);
  if (error) return dbFailure(error);
  revalidatePath("/dashboard", "layout");
  return success();
}

// ---------------------------------------------------------------- staff

export async function addStaff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("business");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const parsed = parseStaffForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { error } = await supabase.from("staff").insert({ ...parsed.value, business_id: business.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard/business");
  return success();
}

export async function deleteStaff(fd: FormData): Promise<void> {
  const o = await ownerOrNull("business");
  if (!o) return;
  const { supabase, business } = o;
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("staff").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/business");
}

// ---------------------------------------------------------------- services

export async function saveService(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("services");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const parsed = parseServiceForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const id = fd.get("id");

  const { error } = isUuid(id)
    ? await supabase.from("services").update(parsed.value).eq("id", id).eq("business_id", business.id)
    : await supabase.from("services").insert({ ...parsed.value, business_id: business.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard/services");
  revalidatePath("/dashboard");
  return success();
}

export async function deleteService(fd: FormData): Promise<void> {
  const o = await ownerOrNull("services");
  if (!o) return;
  const { supabase, business } = o;
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("services").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/services");
}

// ---------------------------------------------------------------- FAQs

export async function saveFaq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("faqs");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const parsed = parseFaqForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const id = fd.get("id");

  const { error } = isUuid(id)
    ? await supabase.from("faqs").update(parsed.value).eq("id", id).eq("business_id", business.id)
    : await supabase.from("faqs").insert({ ...parsed.value, business_id: business.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard/faqs");
  return success();
}

export async function deleteFaq(fd: FormData): Promise<void> {
  const o = await ownerOrNull("faqs");
  if (!o) return;
  const { supabase, business } = o;
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("faqs").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/faqs");
}

// ---------------------------------------------------------------- AI settings

export async function updateAiSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("ai_settings");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const parsed = parseAiSettingsForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { limits } = o.access;
  // Alerts belong to human handover; on other packages any saved webhook is left as it was.
  const { handover_webhook_url, ...rest } = parsed.value;
  const values = limits.humanHandover ? { ...rest, handover_webhook_url } : rest;
  const { error } = await supabase
    .from("ai_settings")
    .upsert({ ...values, business_id: business.id }, { onConflict: "business_id" });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard/settings");
  return success();
}

// ---------------------------------------------------------------- handovers

export async function updateHandoverStatus(fd: FormData): Promise<void> {
  const o = await ownerOrNull("handovers");
  if (!o) return;
  const { supabase, business } = o;
  const id = fd.get("id");
  const status = fd.get("status");
  if (!isUuid(id) || !HANDOVER_STATUSES.includes(status as HandoverStatus)) return;
  if (!o.access.limits.enquiryManagement) return;

  const { data } = await supabase
    .from("handover_requests")
    .update({ status })
    .eq("id", id)
    .eq("business_id", business.id)
    .select("conversation_id")
    .maybeSingle();

  // Once resolved, the conversation no longer needs a person.
  if (data && status === "resolved") {
    await supabase
      .from("conversations")
      .update({ status: "active" })
      .eq("id", (data as { conversation_id: string }).conversation_id)
      .eq("business_id", business.id);
  }
  revalidatePath("/dashboard", "layout");
}
