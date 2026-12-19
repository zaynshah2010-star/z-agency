"use client";

import { Check, CircleAlert, Link2, LoaderCircle, Plus, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";
import { buttonClass } from "./button";
import { useDashT } from "@/components/dashboard/dash-lang";
import { translateMessage } from "@/lib/i18n/dash-core";

type ServerAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Submits a form to a server action without React's automatic reset, so a validation error
 * never wipes what the owner typed. Optionally resets after a successful save (for "add" forms).
 */
export function useActionForm(action: ServerAction, opts: { resetOnSuccess?: boolean; onSuccess?: () => void } = {}) {
  const [state, dispatch, pending] = useActionState(action, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const { resetOnSuccess, onSuccess } = opts;

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return { state, pending, formRef, onSubmit };
}

export function SubmitButton({
  pending,
  children,
  pendingLabel,
  className,
  variant = "primary",
  size = "md",
  icon,
}: {
  /** A picture before the words, so the button is recognised without reading. */
  icon?: "save" | "add" | "connect" | "cancel";
  pending: boolean;
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: "primary" | "secondary";
  size?: "sm" | "md" | "lg";
}) {
  const { t } = useDashT();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass(variant, size, className)}>
      {pending ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : icon ? (
        (() => {
          const I = { save: Check, add: Plus, connect: Link2, cancel: X }[icon];
          return <I className="h-[18px] w-[18px]" aria-hidden="true" />;
        })()
      ) : null}
      {pending ? t(pendingLabel ?? "Saving") : children}
    </button>
  );
}

/** Inline result of the last submit: an error stays until fixed, "Saved" fades after a moment. */
export function FormStatus({ state, successLabel = "Saved" }: { state: ActionState; successLabel?: string }) {
  const [showSaved, setShowSaved] = useState(false);
  const { t: tr } = useDashT();
  useEffect(() => {
    if (!state?.ok) return;
    setShowSaved(true);
    const t = setTimeout(() => setShowSaved(false), 2600);
    return () => clearTimeout(t);
  }, [state]);

  if (state?.error) {
    return (
      <p role="alert" className="flex items-center gap-1.5 text-[13px] text-ember">
        <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
        {translateMessage(tr, state.error)}
      </p>
    );
  }
  return (
    <p aria-live="polite" className={cn("flex items-center gap-1.5 text-[13px] text-sage transition-opacity duration-300", showSaved ? "opacity-100" : "opacity-0")}>
      {showSaved ? (
        <>
          <Check className="h-4 w-4" aria-hidden="true" />
          {tr(successLabel)}
        </>
      ) : null}
    </p>
  );
}
