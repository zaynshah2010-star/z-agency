"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { useMemo } from "react";
import type { ActionState } from "@/lib/action-state";
import type { Lang } from "@/lib/i18n/languages";
import { translator, type Translate } from "@/lib/i18n/translate";
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "./actions";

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
