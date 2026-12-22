"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { useMemo } from "react";
import type { ActionState } from "@/lib/action-state";
import type { Lang } from "@/lib/i18n/languages";
import { translator, type Translate } from "@/lib/i18n/translate";
import { requestPasswordReset, signIn, signInWithGoogle, signUp, updatePassword, type AuthState } from "./actions";

/** The server answers in English; show its messages in the page's language. */
function useTranslated(state: AuthState | ActionState, lang: Lang): { shown: AuthState; t: Translate } {
  const t = translator(lang);
  const shown = useMemo(() => {
    if (!state) return state;
    const s = state as NonNullable<AuthState>;
    return { ...s, error: s.error ? t(s.error) : s.error, message: s.message ? t(s.message) : s.message };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, lang]);
  return { shown, t };
}

export function SignInForm({ next, lang = "en" }: { next?: string; lang?: Lang }) {
  const { state, pending, onSubmit } = useActionForm(signIn);
  const { shown, t } = useTranslated(state, lang);
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={t("Email")} htmlFor="email">
        <Input dir="ltr" id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label={t("Password")} htmlFor="password">
        <Input dir="ltr" id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <p className="-mt-2 text-end text-[13px]">
        <Link href="/forgot-password" className="text-mute hover:text-brass">
          {t("Forgot your password?")}
        </Link>
      </p>
      <FormStatus state={shown} />
      <SubmitButton pending={pending} pendingLabel={t("Signing in")} size="lg" className="w-full">
        {t("Sign in")}
      </SubmitButton>
    </form>
  );
}

/** Google's own "G", in its brand colours. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** "Continue with Google". Sits under the email form; the email and password sign-in is unchanged. */
export function GoogleSignInButton({ next, lang = "en" }: { next?: string; lang?: Lang }) {
  const { state, pending, onSubmit } = useActionForm(signInWithGoogle);
  const { shown, t } = useTranslated(state, lang);
  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <SubmitButton pending={pending} pendingLabel={t("Redirecting to Google")} variant="secondary" size="lg" className="w-full">
        <GoogleMark />
        {t("Continue with Google")}
      </SubmitButton>
      <FormStatus state={shown} />
    </form>
  );
}

function Sent({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-2xl border border-sage/30 bg-sage/[0.06] p-5">
      <CircleCheck className="h-5 w-5 text-sage" aria-hidden="true" />
      <p className="mt-3 text-[15px] font-medium text-chalk">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-soft">{message}</p>
    </div>
  );
}

export function ForgotPasswordForm({ lang = "en" }: { lang?: Lang }) {
  const { state, pending, onSubmit } = useActionForm(requestPasswordReset);
  const { shown, t } = useTranslated(state, lang);
  const message = shown?.message;
  if (state?.ok && message) return <Sent title={t("Check your inbox")} message={message} />;
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label={t("Email")} htmlFor="email">
        <Input dir="ltr" id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <FormStatus state={shown} />
      <SubmitButton pending={pending} pendingLabel={t("Sending")} size="lg" className="w-full">
        {t("Send reset link")}
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ lang = "en" }: { lang?: Lang }) {
  const { state, pending, onSubmit } = useActionForm(updatePassword);
  const { shown, t } = useTranslated(state, lang);
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label={t("New password")} htmlFor="password" hint={t("At least 8 characters.")}>
        <Input dir="ltr" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label={t("Type it again")} htmlFor="confirm">
        <Input dir="ltr" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <FormStatus state={shown} successLabel={t("Saved")} />
      <SubmitButton pending={pending} pendingLabel={t("Saving")} size="lg" className="w-full">
        {t("Save new password")}
      </SubmitButton>
    </form>
  );
}

export function SignUpForm({ lang = "en" }: { lang?: Lang }) {
  const { state, pending, onSubmit } = useActionForm(signUp);
  const { shown, t } = useTranslated(state, lang);
  const message = shown?.message;

  if (state?.ok && message) {
    return (
      <>
        <Sent title={t("Account created")} message={message} />
        <p className="mt-4 text-sm">
          <Link href="/forgot-password" className="text-brass hover:underline">
            {t("Reset your password")}
          </Link>
        </p>
      </>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label={t("Email")} htmlFor="email">
        <Input dir="ltr" id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label={t("Password")} htmlFor="password" hint={t("At least 8 characters.")}>
        <Input dir="ltr" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <FormStatus state={shown} />
      <SubmitButton pending={pending} pendingLabel={t("Creating account")} size="lg" className="w-full">
        {t("Create account")}
      </SubmitButton>
    </form>
  );
}
