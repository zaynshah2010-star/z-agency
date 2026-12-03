"use client";

import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { DEMO_PACKAGE_LABELS, DEMO_PACKAGES, type DemoPackage } from "@/lib/validation/demo";

export function DemoForm({ defaultPackage }: { defaultPackage: DemoPackage }) {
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
        setError(data?.error ?? "Something went wrong. Please try again.");
        return;
      }
      setSent({ name: String(body.name ?? "").trim(), email: String(body.email ?? "").trim() });
    } catch {
      setError("You appear to be offline. Please try again when you're connected.");
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-sage/30 bg-sage/[0.06] p-6" role="status">
        <CircleCheck className="h-6 w-6 text-sage" aria-hidden="true" />
        <p className="mt-3 text-[17px] font-medium text-chalk">Thanks, {sent.name || "we've got it"}.</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-soft">
          Your request is in. We'll get in touch at <span className="text-chalk">{sent.email}</span> to arrange a time.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name" htmlFor="demo-name">
          <Input id="demo-name" name="name" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label="Shop name" htmlFor="demo-shop">
          <Input id="demo-shop" name="shopName" required maxLength={120} autoComplete="organization" />
        </Field>
        <Field label="Email" htmlFor="demo-email">
          <Input id="demo-email" name="email" type="email" required maxLength={200} autoComplete="email" />
        </Field>
        <Field label="Phone (optional)" htmlFor="demo-phone">
          <Input id="demo-phone" name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </Field>
      </div>
      <Field label="Package you're interested in" htmlFor="demo-package">
        <Select id="demo-package" name="package" defaultValue={defaultPackage}>
          {DEMO_PACKAGES.map((p) => (
            <option key={p} value={p}>
              {DEMO_PACKAGE_LABELS[p]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Anything we should know? (optional)" htmlFor="demo-message">
        <Textarea id="demo-message" name="message" maxLength={1000} rows={4} placeholder="How many chairs, which booking system you use, best times to call…" />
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
        {sending ? "Sending" : "Request a demo"}
      </button>
      <p className="text-xs leading-relaxed text-mute">We only use these details to arrange your demo.</p>
    </form>
  );
}
