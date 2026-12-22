import Link from "next/link";
import { getSupabasePublicEnv } from "@/lib/env";
import { GoogleSignInButton, SignInForm } from "../auth-forms";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const configured = getSupabasePublicEnv() !== null;
  const { lang, t } = await getT();

  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">{t("Sign in")}</h1>
      <p className="mt-2 text-[15px] text-mute">{t("Manage your shop's AI receptionist.")}</p>

      {!configured ? (
        <div role="alert" className="mt-6 rounded-xl border border-brass/30 bg-brass/[0.06] p-4 text-sm leading-relaxed text-soft">
          Supabase isn't connected yet. Add <code className="text-chalk">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="text-chalk">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code className="text-chalk">.env.local</code>, then restart the app.
        </div>
      ) : null}
      {error === "confirm" ? (
        <div role="alert" className="mt-6 rounded-xl border border-ember/30 bg-ember/[0.06] p-4 text-sm text-soft">
          {t("That confirmation link didn't work. It may have expired, or been opened in a different browser. Try signing in, or sign up again.")}
        </div>
      ) : null}

      {error === "google" ? (
        <div role="alert" className="mt-6 rounded-xl border border-ember/30 bg-ember/[0.06] p-4 text-sm text-soft">
          {t("Google sign-in didn't finish. Try again, or sign in with your email and password.")}
        </div>
      ) : null}

      <div className="mt-8">
        <SignInForm next={next} lang={lang} />
      </div>
      {configured ? (
        <>
          <div className="my-6 flex items-center gap-3 text-[13px] text-mute" role="separator">
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
            {t("or")}
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
          <GoogleSignInButton next={next} lang={lang} />
        </>
      ) : null}
      <p className="mt-8 text-sm text-mute">
        {t("New here?")}{" "}
        <Link href="/sign-up" className="text-brass hover:underline">
          {t("Create an account")}
        </Link>
      </p>
    </>
  );
}
