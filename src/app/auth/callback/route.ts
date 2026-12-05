import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Only these pages can follow a sign-in link, so the link can't be used to send people elsewhere. */
const NEXT_PAGES = ["/dashboard", "/reset-password"];

/** Email confirmation and password reset links land here with a one-time code, which becomes a session cookie. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const target = next && NEXT_PAGES.includes(next) ? next : "/dashboard";
  if (code) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${origin}${target}`);
    } catch {
      // fall through to the error redirect
    }
  }
  if (target === "/reset-password") return NextResponse.redirect(`${origin}/reset-password`);
  return NextResponse.redirect(`${origin}/sign-in?error=confirm`);
}
