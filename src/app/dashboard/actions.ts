"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { HANDOVER_STATUSES, type HandoverStatus } from "@/lib/ai/types";
import { getOwnerContext, getOwnerEntitlement, requireBusiness } from "@/lib/auth/context";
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
 * Every action re-checks the session and scopes writes to the owner's business id.
 * Row Level Security enforces the same rule in the database.
 */

type DbError = { code?: string; message: string } | null;

function dbFailure(error: DbError): ActionState {
  if (error?.code === "23505") return failure("That chat link is already taken. Try another.");
  return failure("Couldn't save. Check your connection and try again.");
}

// ---------------------------------------------------------------- business

export async function createBusiness(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getOwnerContext();
  if (!ctx.user) redirect("/sign-in");
  if (ctx.business) redirect("/dashboard");

  const parsed = parseNewBusinessForm(fd);
  if (!parsed.ok) return failure(parsed.error);

  const { error } = await ctx.supabase.from("businesses").insert({ ...parsed.value, owner_id: ctx.user.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function updateBusiness(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const parsed = parseBusinessForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { error } = await supabase.from("businesses").update(parsed.value).eq("id", business.id);
  if (error) return dbFailure(error);
  revalidatePath("/dashboard", "layout");
  return success();
}

// ---------------------------------------------------------------- staff

export async function addStaff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const parsed = parseStaffForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { error } = await supabase.from("staff").insert({ ...parsed.value, business_id: business.id });
  if (error) return dbFailure(error);
  revalidatePath("/dashboard/business");
  return success();
}

export async function deleteStaff(fd: FormData): Promise<void> {
  const { supabase, business } = await requireBusiness();
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("staff").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/business");
}

// ---------------------------------------------------------------- services

export async function saveService(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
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
  const { supabase, business } = await requireBusiness();
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("services").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/services");
}

// ---------------------------------------------------------------- FAQs

export async function saveFaq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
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
  const { supabase, business } = await requireBusiness();
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await supabase.from("faqs").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/dashboard/faqs");
}

// ---------------------------------------------------------------- AI settings

export async function updateAiSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const parsed = parseAiSettingsForm(fd);
  if (!parsed.ok) return failure(parsed.error);
  const { limits } = await getOwnerEntitlement();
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
  const { supabase, business } = await requireBusiness();
  const id = fd.get("id");
  const status = fd.get("status");
  if (!isUuid(id) || !HANDOVER_STATUSES.includes(status as HandoverStatus)) return;
  if (!(await getOwnerEntitlement()).limits.enquiryManagement) return;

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
