import { getSupabasePublicEnv } from "../env";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Is this request from a Super Admin? Admins can test any shop's receptionist for support and testing,
 * even before the shop's trial or subscription starts. Shop owners can't: the AI only runs for them once a
 * trial or subscription is active. Checked on the server from the session cookie and the database's
 * is_platform_admin(), never from anything the page sends.
 */
export async function requestIsPlatformAdmin(): Promise<boolean> {
  if (!getSupabasePublicEnv()) return false;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase.rpc("is_platform_admin");
    return data === true;
  } catch {
    return false;
  }
}
