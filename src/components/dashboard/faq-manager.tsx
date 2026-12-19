"use client";

import { CircleHelp, Pencil } from "lucide-react";
import { useState } from "react";
import { deleteFaq, saveFaq } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Field, Input, Textarea } from "@/components/ui/form";
import { EmptyState, Panel } from "@/components/ui/panel";
import type { FaqRow } from "@/lib/db/types";
import { useDashT } from "@/components/dashboard/dash-lang";

function FaqForm({ faq, onDone }: { faq?: FaqRow; onDone?: () => void }) {
  const { t } = useDashT();
  const { state, pending, onSubmit, formRef } = useActionForm(saveFaq, { resetOnSuccess: !faq, onSuccess: onDone });
  const key = faq?.id ?? "new";
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      {faq ? <input type="hidden" name="id" value={faq.id} /> : null}
      <Field label={t("Question")} htmlFor={`q-${key}`}>
        <Input id={`q-${key}`} name="question" defaultValue={faq?.question} required maxLength={300} placeholder={t("Do you take walk-ins?")} />
      </Field>
      <Field label={t("Answer")} htmlFor={`a-${key}`}>
        <Textarea id={`a-${key}`} name="answer" defaultValue={faq?.answer} required maxLength={1500} rows={3} placeholder={t("Yes, when a chair is free. Saturdays get busy, so booking is best.")} />
      </Field>
      <div className="flex items-center justify-end gap-3">
        <FormStatus state={state} successLabel={faq ? "Saved" : "Added"} />
        {onDone && faq ? (
          <Button variant="ghost" onClick={onDone}>
            {t("Cancel")}
          </Button>
        ) : null}
        <SubmitButton pending={pending} variant={faq ? "primary" : "secondary"} icon={faq ? "save" : "add"}>
          {faq ? t("Save") : t("Add a question")}
        </SubmitButton>
      </div>
    </form>
  );
}

function FaqItem({ faq }: { faq: FaqRow }) {
  const { t } = useDashT();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="bg-graphite/40 px-5 py-5 sm:px-6">
        <FaqForm faq={faq} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="flex items-start gap-4 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-chalk">{faq.question}</p>
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-soft">{faq.answer}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)} aria-label={`${t("Edit")}: ${faq.question}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Edit")}
        </Button>
        <ConfirmDelete action={deleteFaq} id={faq.id} />
      </div>
    </li>
  );
}

export function FaqManager({ faqs }: { faqs: FaqRow[] }) {
  const { t } = useDashT();
  return (
    <div className="space-y-8">
      <Panel title={t("Add a question")}>
        <FaqForm />
      </Panel>
      <Panel title={t("Your questions")} bodyClassName="p-0 sm:p-0">
        {faqs.length === 0 ? (
          <EmptyState icon={<CircleHelp className="h-7 w-7" />} title={t("No questions yet")}>
            {t("Add the questions you get asked most: parking, walk-ins, card payments, kids' cuts.")}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {faqs.map((f) => (
              <FaqItem key={f.id} faq={f} />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
