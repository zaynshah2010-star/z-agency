/** Typed access to environment variables. Each getter returns null when a value is missing. */

export function getSupabasePublicEnv(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return url && anonKey ? { url, anonKey } : null;
}

/** Server only: includes the service role key. */
export function getSupabaseAdminEnv(): { url: string; serviceRoleKey: string } | null {
  const pub = getSupabasePublicEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return pub && serviceRoleKey ? { url: pub.url, serviceRoleKey } : null;
}

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}
