import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Email confirmation lands here with a one-time code, which becomes a session cookie. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${origin}/dashboard`);
    } catch {
      // fall through to the error redirect
    }
  }
  return NextResponse.redirect(`${origin}/sign-in?error=confirm`);
}
