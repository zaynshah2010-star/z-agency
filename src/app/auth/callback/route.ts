import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { GOOGLE_FLOW_COOKIE, GOOGLE_FLOW_COOKIE_PATH, safeNextPath } from "@/lib/auth/next-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Only these pages can follow a sign-in link, so the link can't be used to send people elsewhere. */
const NEXT_PAGES = ["/dashboard", "/reset-password"];

/** Email confirmation, password reset and Google sign-in all land here with a one-time code, which becomes a session cookie. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  // Back from Google? The cookie set by "Continue with Google" says so, and holds the page to open next.
  // Email links carry their own ?next=, so a leftover cookie from an abandoned Google attempt never hijacks them.
  const jar = await cookies();
  const googleNext = jar.get(GOOGLE_FLOW_COOKIE)?.value;
  if (googleNext !== undefined) jar.delete({ name: GOOGLE_FLOW_COOKIE, path: GOOGLE_FLOW_COOKIE_PATH });
  const fromGoogle = googleNext !== undefined && !next;

  const target = fromGoogle ? safeNextPath(googleNext) : next && NEXT_PAGES.includes(next) ? next : "/dashboard";
  if (code) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${origin}${target}`);
    } catch {
      // fall through to the error redirect
    }
  }
  // Google was cancelled, refused or timed out: say so, instead of the email-link message.
  if (fromGoogle) return NextResponse.redirect(`${origin}/sign-in?error=google`);
  if (target === "/reset-password") return NextResponse.redirect(`${origin}/reset-password`);
  return NextResponse.redirect(`${origin}/sign-in?error=confirm`);
}
