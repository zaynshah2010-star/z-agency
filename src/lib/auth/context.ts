import { redirect } from "next/navigation";
import { cache } from "react";
import { loadEntitlement, toEntitlement, type Entitlement } from "../billing/entitlement";
import type { BusinessRow } from "../db/types";
import { createSupabaseServerClient } from "../supabase/server";

/** The signed-in owner and their business, loaded once per request. */
export const getOwnerContext = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, business: null };

  const { data, error } = await supabase.from("businesses").select("*").eq("owner_id", user.id).maybeSingle();
  if (error) throw new Error(`Could not load your business: ${error.message}`);
  return { supabase, user, business: (data as BusinessRow | null) ?? null };
});

/** For dashboard pages and actions: guarantees a signed-in owner with a business. */
export async function requireBusiness() {
  const ctx = await getOwnerContext();
  if (!ctx.user) redirect("/sign-in");
  if (!ctx.business) redirect("/dashboard");
  return { supabase: ctx.supabase, user: ctx.user, business: ctx.business };
}

/** The signed-in owner's package, loaded once per request. Read through RLS, so only their own shop. */
export const getOwnerEntitlement = cache(async (): Promise<Entitlement> => {
  const { supabase, business } = await getOwnerContext();
  if (!business) return toEntitlement(null);
  return loadEntitlement(supabase, business.id);
});
