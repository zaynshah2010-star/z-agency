import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { areaAllowed, loadAccess, toAccess, withDevBypass, type Access, type DashboardArea } from "../billing/access";
import { devBypassEnabled } from "../billing/dev-bypass";
import type { BusinessRow } from "../db/types";
import { createSupabaseServerClient } from "../supabase/server";
import { isUuid } from "../utils";

/**
 * Super Admin support view: which shop's dashboard an admin is looking at. The cookie only selects the
 * shop. Whether the admin may see it is decided by the database: its row policies show a shop to an admin
 * only while a logged, time-limited support grant (admin_open_support_access) is open, and never allow writes.
 */
export const SUPPORT_COOKIE = "zag_support_shop";

/** The signed-in user and the shop their dashboard shows, loaded once per request. */
export const getOwnerContext = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, business: null, isAdmin: false, support: false };

  const { data: adminCheck, error: adminError } = await supabase.rpc("is_platform_admin");
  const isAdmin = !adminError && adminCheck === true;

  if (isAdmin) {
    const supportShop = (await cookies()).get(SUPPORT_COOKIE)?.value;
    if (isUuid(supportShop)) {
      const { data } = await supabase.from("businesses").select("*").eq("id", supportShop).maybeSingle();
      if (data) return { supabase, user, business: data as BusinessRow, isAdmin, support: true };
    }
  }

  const { data, error } = await supabase.from("businesses").select("*").eq("owner_id", user.id).maybeSingle();
  if (error) throw new Error(`Could not load your business: ${error.message}`);
  return { supabase, user, business: (data as BusinessRow | null) ?? null, isAdmin, support: false };
});

/** For dashboard pages: a signed-in owner with a business, or a Super Admin in support view. */
export async function requireBusiness() {
  const ctx = await getOwnerContext();
  if (!ctx.user) redirect("/sign-in");
  if (!ctx.business) redirect("/dashboard");
  return { supabase: ctx.supabase, user: ctx.user, business: ctx.business, support: ctx.support, isAdmin: ctx.isAdmin };
}

/**
 * The shop's subscription and what it allows, loaded once per request through the viewer's own session,
 * so RLS limits it to their own shop (or the shop an admin has support access to).
 */
export const getShopAccess = cache(async (): Promise<Access> => {
  const { supabase, business, isAdmin } = await getOwnerContext();
  if (!business) return toAccess(null);
  const access = await loadAccess(supabase, business.id);
  return isAdmin && devBypassEnabled() ? withDevBypass(access) : access;
});

/** For dashboard pages: the shop, its access, and whether this page is open on its subscription. */
export async function requireArea(area: DashboardArea) {
  const ctx = await requireBusiness();
  const access = await getShopAccess();
  return { ...ctx, access, allowed: areaAllowed(access, area) };
}

export class ActionRefused extends Error {}

/**
 * For dashboard actions: only the shop's owner can change anything (support view is read-only), and only
 * in parts of the dashboard their subscription opens. Throws ActionRefused otherwise.
 */
export async function requireOwnerAction(area: DashboardArea) {
  const ctx = await requireBusiness();
  if (ctx.support) throw new ActionRefused("Support view is read-only.");
  const access = await getShopAccess();
  if (!areaAllowed(access, area)) throw new ActionRefused("This isn't available on your current subscription. See Package.");
  return { supabase: ctx.supabase, user: ctx.user, business: ctx.business, access };
}
