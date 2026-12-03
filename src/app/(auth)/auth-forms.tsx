"use client";

import { CircleCheck } from "lucide-react";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { signIn, signUp, type AuthState } from "./actions";

export function SignInForm({ next }: { next?: string }) {
  const { state, pending, onSubmit } = useActionForm(signIn);
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormStatus state={state} />
      <SubmitButton pending={pending} pendingLabel="Signing in" size="lg" className="w-full">
        Sign in
      </SubmitButton>
    </form>
  );
}

export function SignUpForm() {
  const { state, pending, onSubmit } = useActionForm(signUp);
  const message = (state as AuthState)?.message;

  if (state?.ok && message) {
    return (
      <div className="rounded-2xl border border-sage/30 bg-sage/[0.06] p-5">
        <CircleCheck className="h-5 w-5 text-sage" aria-hidden="true" />
        <p className="mt-3 text-[15px] font-medium text-chalk">Account created</p>
        <p className="mt-1 text-sm leading-relaxed text-soft">{message}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 8 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <FormStatus state={state} />
      <SubmitButton pending={pending} pendingLabel="Creating account" size="lg" className="w-full">
        Create account
      </SubmitButton>
    </form>
  );
}
