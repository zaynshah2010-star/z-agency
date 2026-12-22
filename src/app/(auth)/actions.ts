"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { failure, type ActionState } from "@/lib/action-state";
import { GOOGLE_FLOW_COOKIE, GOOGLE_FLOW_COOKIE_PATH, safeNextPath } from "@/lib/auth/next-path";
import { getAppUrl } from "@/lib/env";
import { createSupabaseServerClient, SupabaseConfigError } from "@/lib/supabase/server";

export type AuthState = (ActionState & { message?: string }) | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readCredentials(fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  return { email, password };
}

function safeNext(value: FormDataEntryValue | null): string {
  const v = typeof value === "string" ? value : "";
  return (v.startsWith("/dashboard") || v.startsWith("/admin")) && !v.startsWith("//") ? v : "/dashboard";
}

async function client() {
  try {
    return { supabase: await createSupabaseServerClient(), error: null };
  } catch (e) {
    return {
      supabase: null,
      error: e instanceof SupabaseConfigError ? "Supabase isn't configured yet. Add your keys to .env.local and restart." : "Couldn't reach the sign-in service.",
    };
  }
}

export async function signIn(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(fd);
  if (!EMAIL_RE.test(email) || !password) return failure("Enter your email and password.");

  const { supabase, error: configError } = await client();
  if (!supabase) return failure(configError!);

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") return failure("Confirm your email first. Check your inbox for the link.");
    if (error.status === 429) return failure("Too many attempts. Wait a minute and try again.");
    return failure("That email and password don't match an account.");
  }
  redirect(safeNext(fd.get("next")));
}

/**
 * "Continue with Google": asks Supabase for the Google sign-in address and sends the browser there. Google
 * returns to /auth/callback, which turns the one-time code into a session. A person who already has an
 * account with the same (verified) email signs in to that account. A new person gets a new account and
 * lands on "Set up your shop", exactly like an email sign-up. Nothing here can grant admin access.
 */
export async function signInWithGoogle(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const { supabase, error: configError } = await client();
  if (!supabase) return failure(configError!);

  const origin = (await headers()).get("origin") ?? getAppUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data?.url) {
    console.error("[auth] google sign-in could not start", error?.code ?? error?.status);
    return failure("Couldn't start Google sign-in. Try again in a moment.");
  }

  (await cookies()).set(GOOGLE_FLOW_COOKIE, safeNextPath(fd.get("next")), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: GOOGLE_FLOW_COOKIE_PATH,
    maxAge: 600,
  });
  redirect(data.url);
}

export async function signUp(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(fd);
  if (!EMAIL_RE.test(email)) return failure("Enter a valid email address.");
  if (password.length < 8) return failure("Use a password of at least 8 characters.");

  const { supabase, error: configError } = await client();
  if (!supabase) return failure(configError!);

  const origin = (await headers()).get("origin") ?? getAppUrl();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) {
    if (error.code === "weak_password") return failure("Choose a stronger password.");
    if (error.status === 429) return failure("Too many attempts. Wait a minute and try again.");
    return failure(error.message || "Couldn't create your account.");
  }
  // Email confirmation off: signed in immediately.
  if (data.session) redirect("/dashboard");
  // Supabase answers the same way for an email that already has an account (and sends nothing), so the
  // message covers both without revealing which emails are registered.
  return {
    ok: true,
    at: Date.now(),
    message: "Check your inbox for a confirmation link, then sign in. Nothing arriving after a few minutes? This email may already have an account: sign in, or reset your password.",
  };
}

/** Always gives the same answer, so the form can't be used to find out which emails have accounts. */
export async function requestPasswordReset(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return failure("Enter a valid email address.");

  const { supabase, error: configError } = await client();
  if (!supabase) return failure(configError!);

  const origin = (await headers()).get("origin") ?? getAppUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error?.status === 429) return failure("Too many emails sent recently. Wait a few minutes and try again.");
  if (error) console.error("[auth] password reset email failed", error.code ?? error.status);
  return {
    ok: true,
    at: Date.now(),
    message: "If there's an account for that email, a link to choose a new password is on its way. Open it in this browser. It works once and expires after an hour.",
  };
}

/** Sets a new password for the signed-in user (the reset link signs them in first). */
export async function updatePassword(_prev: AuthState, fd: FormData): Promise<AuthState> {
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return failure("Use a password of at least 8 characters.");
  if (password !== confirm) return failure("The two passwords don't match.");

  const { supabase, error: configError } = await client();
  if (!supabase) return failure(configError!);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return failure("Your reset link has expired. Request a new one.");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password") return failure("Choose a stronger password.");
    if (error.code === "same_password") return failure("Choose a password you haven't used for this account.");
    return failure("Couldn't save your new password. Request a new reset link and try again.");
  }
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  const { supabase } = await client();
  if (supabase) await supabase.auth.signOut();
  redirect("/sign-in");
}
