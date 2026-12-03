"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { failure, type ActionState } from "@/lib/action-state";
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
  return { ok: true, at: Date.now(), message: "Check your inbox for a confirmation link, then sign in." };
}

export async function signOut(): Promise<void> {
  const { supabase } = await client();
  if (supabase) await supabase.auth.signOut();
  redirect("/sign-in");
}
