import Link from "next/link";
import { getSupabasePublicEnv } from "@/lib/env";
import { SignInForm } from "../auth-forms";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const configured = getSupabasePublicEnv() !== null;

  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">Sign in</h1>
      <p className="mt-2 text-[15px] text-mute">Manage your shop's AI receptionist.</p>

      {!configured ? (
        <div role="alert" className="mt-6 rounded-xl border border-brass/30 bg-brass/[0.06] p-4 text-sm leading-relaxed text-soft">
          Supabase isn't connected yet. Add <code className="text-chalk">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="text-chalk">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code className="text-chalk">.env.local</code>, then restart the app.
        </div>
      ) : null}
      {error === "confirm" ? (
        <div role="alert" className="mt-6 rounded-xl border border-ember/30 bg-ember/[0.06] p-4 text-sm text-soft">
          That confirmation link didn't work. It may have expired, or been opened in a different browser. Try signing in, or sign up again.
        </div>
      ) : null}

      <div className="mt-8">
        <SignInForm next={next} />
      </div>
      <p className="mt-8 text-sm text-mute">
        New here?{" "}
        <Link href="/sign-up" className="text-brass hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
