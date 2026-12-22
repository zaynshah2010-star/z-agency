/**
 * Where a Google sign-in may send someone afterwards. Same rule as the password form: only the owner
 * dashboard or the admin panel, never another site.
 */
export function safeNextPath(value: unknown): string {
  const v = typeof value === "string" ? value : "";
  const ok = (v.startsWith("/dashboard") || v.startsWith("/admin")) && !v.startsWith("//") && !v.includes("\\");
  return ok ? v : "/dashboard";
}

/**
 * Short-lived cookie set when someone taps "Continue with Google". It holds the page to open afterwards,
 * and tells /auth/callback that this return trip came from Google (so a cancelled or failed Google
 * sign-in gets its own message, not the email-link one). Scoped to /auth, never readable by scripts.
 */
export const GOOGLE_FLOW_COOKIE = "zag_google_next";
export const GOOGLE_FLOW_COOKIE_PATH = "/auth";
