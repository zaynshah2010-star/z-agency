"use client";

import { MessageCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { createTill, voidPayment } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { CopyButton, CopyField } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import type { CountryCode } from "@/lib/knowledge/country";
import { LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { reportText, type DaySummary, type ReportFeedback } from "@/lib/takings/report";

/** Makes a till link and shows it once. */
export function NewTillForm() {
  const { state, pending, onSubmit, formRef } = useActionForm(createTill, { resetOnSuccess: true });
  const link = (state as { link?: string } | undefined)?.link;
  return (
    <div className="space-y-4">
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
        <Input name="name" aria-label="Tablet name" placeholder="Tablet name, e.g. Front desk" maxLength={60} className="sm:flex-1" />
        <SubmitButton pending={pending} variant="secondary" pendingLabel="Creating">
          Create till link
        </SubmitButton>
      </form>
      <FormStatus state={state} successLabel="Created" />
      {link ? (
        <div className="rounded-xl border border-brass/40 bg-brass/[0.06] p-4">
          <p className="mb-2 text-[13.5px] text-soft">
            Open this link on the shop’s tablet or phone and add it to the home screen. It’s shown only once. Anyone with it can log
            payments, so keep it on the shop’s device.
          </p>
          <CopyField value={link} label="Copy link" />
        </div>
      ) : null}
    </div>
  );
}

export function VoidPaymentForm({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useActionForm(voidPayment);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[13px] text-mute underline-offset-4 hover:text-ember hover:underline">
        Cancel
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2" noValidate>
      <input type="hidden" name="id" value={id} />
      <Input name="reason" aria-label="Reason" placeholder="Reason" maxLength={200} required className="h-9 w-44" />
      <SubmitButton pending={pending} variant="secondary" size="sm" pendingLabel="Cancelling">
        Cancel payment
      </SubmitButton>
      <button type="button" onClick={() => setOpen(false)} className="text-[13px] text-mute hover:text-chalk">
        Keep
      </button>
      <FormStatus state={state} successLabel="Cancelled" />
    </form>
  );
}

/** The end-of-day report, in the language the owner wants, ready to copy or send on WhatsApp. */
export function ReportCard({
  summary,
  shopName,
  dateLabel,
  country,
  feedback,
}: {
  summary: DaySummary;
  shopName: string;
  dateLabel: string;
  country: CountryCode;
  feedback?: ReportFeedback;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const text = useMemo(() => reportText(summary, { shopName, dateLabel, country, lang, feedback }), [summary, shopName, dateLabel, country, lang, feedback]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="report-lang" className="text-[13px] text-mute">
          Language
        </label>
        <select
          id="report-lang"
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className="h-9 rounded-lg border border-line-strong bg-ink/40 px-2 text-[13.5px] text-soft"
        >
          {LANGS.map((l) => (
            <option key={l} value={l} className="bg-charcoal">
              {LANG_META[l].native}
            </option>
          ))}
        </select>
      </div>
      <pre dir="auto" className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-ink/40 p-4 font-sans text-[14px] leading-relaxed text-soft">
        {text}
      </pre>
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md")}>
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Send on WhatsApp
        </a>
        <CopyButton value={text} label="Copy report" />
      </div>
    </div>
  );
}
