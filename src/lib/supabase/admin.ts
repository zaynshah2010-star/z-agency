import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminEnv } from "../env";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses Row Level Security, so it is only used by server routes that
 * scope every query to a single business. The `server-only` import stops it reaching the browser.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const env = getSupabaseAdminEnv();
  if (!env) return null;
  if (!cached) {
    cached = createClient(env.url, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
