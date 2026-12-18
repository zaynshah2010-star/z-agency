"use server";

import { revalidatePath } from "next/cache";
import { hasAllNames, parseServiceNames, translateServiceName, type ServiceNames } from "@/lib/i18n/service-names";
import { createLlmFromEnv } from "@/lib/ai/llm";
import { redirect } from "next/navigation";
import { failure, success, type ActionState } from "@/lib/action-state";
import { HANDOVER_STATUSES, type HandoverStatus } from "@/lib/ai/types";
import type { DashboardArea } from "@/lib/billing/access";
import { ActionRefused, getOwnerContext, requireOwnerAction } from "@/lib/auth/context";
import { isUuid } from "@/lib/utils";
import { hashTillToken, newTillToken } from "@/lib/takings/token";
import { getAppUrl } from "@/lib/env";
import {
  parseAiSettingsForm,
  parseBusinessForm,
  parseFaqForm,
  parseNewBusinessForm,
  parseServiceForm,
  parseServiceNameFields,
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

  // Names on the till in every language. Keep the old ones unless the name itself changed, put the
  // owner's own corrections on top, and fill any gaps automatically.
  let names: ServiceNames = {};
  if (isUuid(id)) {
    const prev = await supabase.from("services").select("service_name, name_i18n").eq("id", id).eq("business_id", business.id).maybeSingle();
    const row = prev.data as { service_name: string; name_i18n: unknown } | null;
    if (row && row.service_name === parsed.value.service_name) names = parseServiceNames(row.name_i18n);
  }
  names = { ...names, ...parseServiceNameFields(fd) };
  if (!hasAllNames(names)) {
    const auto = await translateServiceName(createLlmFromEnv(), parsed.value.service_name);
    if (auto) names = { ...auto, ...names };
  }
  const value = { ...parsed.value, name_i18n: Object.keys(names).length > 0 ? names : null };

  const { error } = isUuid(id)
    ? await supabase.from("services").update(value).eq("id", id).eq("business_id", business.id)
    : await supabase.from("services").insert({ ...value, business_id: business.id });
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

// ---------------------------------------------------------------- takings

export type TillLinkState = (ActionState & { link?: string }) | undefined;

/** Makes a link for a shop tablet. The link is shown once; only its hash is stored. */
export async function createTill(_prev: TillLinkState, fd: FormData): Promise<TillLinkState> {
  const o = await owner("takings");
  if (!o.ok) return o.state;
  const { supabase, business } = o;
  const name = String(fd.get("name") ?? "").trim() || "Shop tablet";
  if (name.length > 60) return failure("Keep the name under 60 characters.");
  const token = newTillToken();
  const { error } = await supabase.from("till_devices").insert({ business_id: business.id, name, token_hash: hashTillToken(token) });
  if (error) return failure("Couldn't create the till link. Try again.");
  revalidatePath("/dashboard/takings");
  return { ok: true, at: Date.now(), link: `${getAppUrl()}/till/${token}` };
}

export async function revokeTill(fd: FormData): Promise<void> {
  const o = await ownerOrNull("takings");
  if (!o) return;
  const id = fd.get("id");
  if (!isUuid(id)) return;
  await o.supabase.from("till_devices").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("business_id", o.business.id);
  revalidatePath("/dashboard/takings");
}

/** Cancels a payment. It stays on record, marked cancelled with the reason, and leaves the totals. */
export async function voidPayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const o = await owner("takings");
  if (!o.ok) return o.state;
  const id = fd.get("id");
  if (!isUuid(id)) return failure("Unknown payment.");
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 3) return failure("Give a short reason, for example “wrong service”.");
  const { error } = await o.supabase.rpc("void_payment", { p_payment_id: id, p_reason: reason.slice(0, 200) });
  if (error) return failure(error.code === "P0002" ? "That payment was already cancelled." : "Couldn't cancel it. Try again.");
  revalidatePath("/dashboard/takings");
  return success();
}
