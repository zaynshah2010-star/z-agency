import { getSupabasePublicEnv } from "../env";
import { createSupabaseServerClient } from "../supabase/server";

/**
 * Before a shop's package is active, only its owner (or a Super Admin) can use its chat, to test it.
 * Checked on the server from the session cookie, never from anything the page sends.
 */
export async function canPreviewShop(ownerId: string): Promise<boolean> {
  if (!getSupabasePublicEnv()) return false;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    if (user.id === ownerId) return true;
    const { data } = await supabase.rpc("is_platform_admin");
    return data === true;
  } catch {
    return false;
  }
}
