/**
 * Development and testing access for a Super Admin, without paying.
 *
 * On only when ZAGENCY_DEV_BYPASS=true AND the app is not running in production:
 * - on Vercel, VERCEL_ENV must be "preview" or "development" (never "production");
 * - elsewhere, NODE_ENV must be "development" (that is, `next dev`).
 *
 * Even then it only applies to a signed-in user the database confirms is a platform admin, and only to
 * what that admin sees and tests. It never changes a subscription and never opens anything to the public.
 */
export function devBypassEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.ZAGENCY_DEV_BYPASS?.trim().toLowerCase() !== "true") return false;
  const vercelEnv = env.VERCEL_ENV?.trim();
  if (vercelEnv) return vercelEnv !== "production";
  return env.NODE_ENV === "development";
}
