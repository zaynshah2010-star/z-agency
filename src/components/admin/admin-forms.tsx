"use client";

import { LockOpen, Pause, Play } from "lucide-react";
import { useState } from "react";
import { linkSubscription, openSupportAccess, setShopPlan, setShopStatus } from "@/app/admin/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

/** Pause asks for a reason (it goes in the audit log). Reactivating is one click, also logged. */
export function ShopStatusForm({ id, suspended, name }: { id: string; suspended: boolean; name: string }) {
  const [asking, setAsking] = useState(false);
  const { state, pending, onSubmit } = useActionForm(setShopStatus, { onSuccess: () => setAsking(false) });

  if (suspended) {
    return (
      <form onSubmit={onSubmit} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="suspend" value="false" />
        <SubmitButton pending={pending} pendingLabel="Reactivating">
          <Play className="h-4 w-4" aria-hidden="true" />
          Reactivate {name}
        </SubmitButton>
        <FormStatus state={state} successLabel="Reactivated and logged" />
      </form>
    );
  }

  if (!asking) {
    return (
      <div className="space-y-3">
        <Button variant="secondary" onClick={() => setAsking(true)}>
          <Pause className="h-4 w-4" aria-hidden="true" />
          Pause this shop
        </Button>
        <FormStatus state={state} successLabel="Done and logged" />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-ember/40 bg-ember/[0.05] p-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="suspend" value="true" />
      <Field label={`Why are you pausing ${name}?`} htmlFor="pause-reason" hint="Saved in the audit log. The shop's chat page and website chat go offline straight away.">
        <Textarea id="pause-reason" name="reason" rows={2} maxLength={500} required autoFocus className="min-h-0" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Pausing">
          Pause shop
        </SubmitButton>
        <Button variant="ghost" onClick={() => setAsking(false)}>
          Cancel
        </Button>
        <FormStatus state={state} />
      </div>
    </form>
  );
}

/** Conversations stay locked until an admin gives a reason. Access lasts 30 minutes and is logged. */
export function SupportAccessForm({ id }: { id: string }) {
  const { state, pending, onSubmit } = useActionForm(openSupportAccess);
  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field
        label="Reason for opening this shop's conversations"
        htmlFor="access-reason"
        hint="For example: “Owner emailed asking why the assistant gave the wrong closing time.” Saved in the audit log and shown to the shop owner."
      >
        <Textarea id="access-reason" name="reason" rows={2} maxLength={500} required className="min-h-0" />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Opening" variant="secondary">
          <LockOpen className="h-4 w-4" aria-hidden="true" />
          Open for 30 minutes
        </SubmitButton>
        <FormStatus state={state} successLabel="Access opened and logged" />
      </div>
    </form>
  );
}

/** Set a package by hand, with a reason for the audit log. "Whop decides" clears the manual package. */
export function ShopPlanForm({ id, current }: { id: string; current: string | null }) {
  const [editing, setEditing] = useState(false);
  const { state, pending, onSubmit } = useActionForm(setShopPlan, { onSuccess: () => setEditing(false) });

  if (!editing) {
    return (
      <div className="space-y-3">
        <Button variant="secondary" onClick={() => setEditing(true)}>
          Change package
        </Button>
        <FormStatus state={state} successLabel="Package saved and logged" />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-line-strong bg-ink/40 p-4" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field label="Package" htmlFor="plan-select" hint="A manual package overrides Whop until you set it back to “Whop decides”.">
        <Select id="plan-select" name="plan" defaultValue={current ?? ""}>
          <option value="">Whop decides (no manual package)</option>
          <option value="starter">Starter</option>
          <option value="growth">Growth</option>
          <option value="complete">Complete</option>
        </Select>
      </Field>
      <Field label="Reason" htmlFor="plan-reason" hint="Saved in the audit log, e.g. “Free first month for a launch partner.”">
        <Input id="plan-reason" name="reason" maxLength={500} required />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Saving">
          Save package
        </SubmitButton>
        <Button variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <FormStatus state={state} />
      </div>
    </form>
  );
}

/** Link a Whop payment to a shop when the emails didn't match, or unlink it. */
export function LinkSubscriptionForm({
  id,
  shops,
  currentShopId,
}: {
  id: string;
  shops: Array<{ id: string; name: string; ownerEmail: string | null }>;
  currentShopId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useActionForm(linkSubscription, { onSuccess: () => setOpen(false) });

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={currentShopId ? "ghost" : "secondary"} size="sm" onClick={() => setOpen(true)}>
          {currentShopId ? "Change shop" : "Link to a shop"}
        </Button>
        <FormStatus state={state} successLabel="Saved and logged" />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-1 grid gap-3 rounded-xl border border-line-strong bg-ink/40 p-4 sm:grid-cols-2" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field label="Shop" htmlFor={`shop-${id}`}>
        <Select id={`shop-${id}`} name="business_id" defaultValue={currentShopId ?? ""}>
          <option value="">Not linked</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.ownerEmail ? ` (${s.ownerEmail})` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Reason" htmlFor={`reason-${id}`} hint="Saved in the audit log.">
        <Input id={`reason-${id}`} name="reason" maxLength={500} required placeholder="Owner confirmed by email" />
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <SubmitButton pending={pending} pendingLabel="Saving" size="sm">
          Save
        </SubmitButton>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <FormStatus state={state} />
      </div>
    </form>
  );
}
