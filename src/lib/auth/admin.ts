import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getOwnerContext } from "./context";

/**
 * Is the signed-in user a Super Admin? Answered by the database (public.is_platform_admin), never by
 * anything the browser sends.
 */
export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const { supabase, user } = await getOwnerContext();
  if (!user) return false;
  const { data, error } = await supabase.rpc("is_platform_admin");
  return !error && data === true;
});

/**
 * Guard for every Super Admin page and action. A barbershop account gets a plain 404, so the panel's
 * existence isn't revealed. Admin data is then read through admin_* database functions using the
 * admin's own session: Postgres checks the role again on every call, so this guard is not the only lock.
 */
export async function requireAdmin() {
  const { supabase, user } = await getOwnerContext();
  if (!user) redirect("/sign-in?next=/admin");
  if (!(await isPlatformAdmin())) notFound();
  return { supabase, user };
}
