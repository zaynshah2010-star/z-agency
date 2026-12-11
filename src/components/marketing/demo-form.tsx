"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { DEMO_PACKAGE_LABELS, DEMO_PACKAGES, type DemoPackage } from "@/lib/validation/demo";
import type { Lang } from "@/lib/i18n/languages";
import { translator } from "@/lib/i18n/translate";

export function DemoForm({ defaultPackage, lang = "en" }: { defaultPackage: DemoPackage; lang?: Lang }) {
  const t = translator(lang);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    setError(null);
    setSending(true);
    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(lang === "en" ? (data?.error ?? t("Something went wrong. Please try again.")) : t("Something went wrong. Please try again."));
        return;
      }
      setSent({ name: String(body.name ?? "").trim(), email: String(body.email ?? "").trim() });
    } catch {
      setError(t("You appear to be offline. Please try again when you're connected."));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-sage/30 bg-sage/[0.06] p-6" role="status">
        <CircleCheck className="h-6 w-6 text-sage" aria-hidden="true" />
        <p className="mt-3 text-[17px] font-medium text-chalk">{sent.name ? t("Thanks, {name}.", { name: sent.name }) : t("Thanks, we've got it.")}</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-soft">
          {t("Your request is in. We'll get in touch at {email} to arrange a time.", { email: sent.email })}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("Your name")} htmlFor="demo-name">
          <Input id="demo-name" name="name" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label={t("Shop name")} htmlFor="demo-shop">
          <Input id="demo-shop" name="shopName" required maxLength={120} autoComplete="organization" />
        </Field>
        <Field label={t("Email")} htmlFor="demo-email">
          <Input dir="ltr" id="demo-email" name="email" type="email" required maxLength={200} autoComplete="email" />
        </Field>
        <Field label={t("Phone (optional)")} htmlFor="demo-phone">
          <Input dir="ltr" id="demo-phone" name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </Field>
      </div>
      <Field label={t("Package you're interested in")} htmlFor="demo-package">
        <Select id="demo-package" name="package" defaultValue={defaultPackage}>
          {DEMO_PACKAGES.map((p) => (
            <option key={p} value={p}>
              {t(DEMO_PACKAGE_LABELS[p])}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Anything we should know? (optional)")} htmlFor="demo-message">
        <Textarea id="demo-message" name="message" dir="auto" maxLength={1000} rows={4} placeholder={t("How many chairs, which booking system you use, best times to call…")} />
      </Field>

      {/* Hidden from people; bots tend to fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="demo-website">Website</label>
        <input id="demo-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-ember">
          <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={sending} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
        {sending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {sending ? t("Sending") : t("Request a demo")}
      </button>
      <p className="text-xs leading-relaxed text-mute">{t("We only use these details to arrange your demo.")}</p>
    </form>
  );
}
