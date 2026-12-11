"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { REQUEST_TYPE_LABELS, type RequestType } from "@/lib/validation/demo";
import type { Lang } from "@/lib/i18n/languages";
import { translator } from "@/lib/i18n/translate";

/** "Join the waitlist": opens a short form in place and saves the request for Super Admin. */
export function WaitlistButton({ type, label, lang = "en" }: { type: Exclude<RequestType, "demo">; label: string; lang?: Lang }) {
  const t = translator(lang);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const id = useId();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const body = { ...Object.fromEntries(fd.entries()), type };
    setError(null);
    setSending(true);
    try {
      const res = await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(lang === "en" ? (data?.error ?? t("Something went wrong. Please try again.")) : t("Something went wrong. Please try again."));
        return;
      }
      setDone(email);
    } catch {
      setError(t("You appear to be offline. Please try again when you're connected."));
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="flex items-start gap-2 text-[14px] leading-relaxed text-soft">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
        {t("You're on the {list}. We'll email {email} when it launches.", { list: t(REQUEST_TYPE_LABELS[type]).toLowerCase(), email: done })}
      </p>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className={buttonClass("secondary", "md")}>
        {label}
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3 rounded-xl border border-line-strong bg-ink/40 p-4 sm:grid-cols-3" aria-label={label}>
      <Field label={t("Your name")} htmlFor={`${id}-name`}>
        <Input id={`${id}-name`} name="name" required maxLength={80} autoComplete="name" />
      </Field>
      <Field label={t("Shop name")} htmlFor={`${id}-shop`}>
        <Input id={`${id}-shop`} name="shopName" required maxLength={120} autoComplete="organization" />
      </Field>
      <Field label={t("Email")} htmlFor={`${id}-email`}>
        <Input dir="ltr" id={`${id}-email`} name="email" type="email" required maxLength={200} autoComplete="email" />
      </Field>
      {/* Hidden from people; bots tend to fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <button type="submit" disabled={sending} className={buttonClass("primary", "md")}>
          {sending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {sending ? t("Joining") : t("Join the waitlist")}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "md")}>
          {t("Cancel")}
        </button>
        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-[13px] text-ember">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        ) : (
          <p className="text-xs text-mute">{t("We'll only use this to tell you when it launches.")}</p>
        )}
      </div>
    </form>
  );
}
