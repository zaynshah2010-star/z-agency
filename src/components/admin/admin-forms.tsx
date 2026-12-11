"use client";

import { LayoutDashboard, LockOpen, Pause, Play } from "lucide-react";
import { useState } from "react";
import { enterSupportView, linkSubscription, manageSubscription, openSupportAccess, setShopStatus, setVoiceNumber, setWhatsAppNumber } from "@/app/admin/actions";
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
        label="Reason for opening this shop's dashboard and conversations"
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

type SubscriptionOp = "trial" | "activate" | "complimentary" | "revoke";

const OPS: Array<{ op: SubscriptionOp; label: string; hint: string }> = [
  { op: "trial", label: "Start or change a trial", hint: "Full package until the end date, within the trial conversation limit." },
  { op: "activate", label: "Activate", hint: "Paid outside Whop, for example by invoice. Leave the date empty for no end date." },
  { op: "complimentary", label: "Give complimentary access", hint: "Free access. Whop updates never remove it; only an admin can." },
  { op: "revoke", label: "End access now", hint: "The receptionist switches off. If they still pay on Whop, cancel it there too, or Whop's next update switches access back on." },
];

function isoDay(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * Super Admin subscription controls for one shop. Every change needs a reason, is checked again in the
 * database, and is written to the subscription history and the audit log.
 */
export function SubscriptionForm({
  id,
  name,
  plan,
  trialDays,
  maxTrialDays,
}: {
  id: string;
  name: string;
  plan: string | null;
  trialDays: number;
  maxTrialDays: number;
}) {
  const [op, setOp] = useState<SubscriptionOp | null>(null);
  const { state, pending, onSubmit } = useActionForm(manageSubscription, { onSuccess: () => setOp(null) });

  if (!op) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {OPS.map((o) => (
            <Button key={o.op} variant={o.op === "revoke" ? "ghost" : "secondary"} size="sm" onClick={() => setOp(o.op)}>
              {o.label}
            </Button>
          ))}
        </div>
        <FormStatus state={state} successLabel="Saved, logged and added to the history" />
      </div>
    );
  }

  const meta = OPS.find((o) => o.op === op)!;
  const today = new Date();
  const defaultTrialEnd = isoDay(new Date(today.getTime() + trialDays * 864e5));
  const maxDate = isoDay(new Date(today.getTime() + (op === "trial" ? maxTrialDays : 730) * 864e5));
  const minDate = isoDay(new Date(today.getTime() + 864e5));

  return (
    <form
      onSubmit={onSubmit}
      className={op === "revoke" ? "space-y-3 rounded-xl border border-ember/40 bg-ember/[0.05] p-4" : "space-y-3 rounded-xl border border-line-strong bg-ink/40 p-4"}
      noValidate
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <p className="text-sm font-medium text-chalk">{meta.label}</p>
      <p className="text-[13px] leading-relaxed text-mute">{meta.hint}</p>
      {op !== "revoke" ? (
        <>
          <Field label="Package" htmlFor={`sub-plan-${id}`}>
            <Select id={`sub-plan-${id}`} name="plan" defaultValue={plan ?? "growth"}>
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="complete">Complete</option>
            </Select>
          </Field>
          <Field
            label={op === "trial" ? "Trial ends on" : "Ends on (optional)"}
            htmlFor={`sub-until-${id}`}
            hint={op === "trial" ? `Up to ${maxTrialDays} days from today. Ends at midnight UK time.` : "Ends at midnight UK time. Up to two years ahead."}
          >
            <Input
              id={`sub-until-${id}`}
              name="until"
              type="date"
              min={minDate}
              max={maxDate}
              defaultValue={op === "trial" ? defaultTrialEnd : ""}
              required={op === "trial"}
            />
          </Field>
        </>
      ) : null}
      <Field label="Reason" htmlFor={`sub-reason-${id}`} hint={`Saved in the audit log and ${name}'s subscription history (the owner doesn't see it).`}>
        <Input id={`sub-reason-${id}`} name="reason" maxLength={500} required />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Saving">
          {op === "revoke" ? "End access" : "Save"}
        </SubmitButton>
        <Button variant="ghost" onClick={() => setOp(null)}>
          Cancel
        </Button>
        <FormStatus state={state} />
      </div>
    </form>
  );
}

/** Opens the shop's own dashboard read-only, while support access is open. */
export function SupportViewButton({ id }: { id: string }) {
  return (
    <form action={enterSupportView}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" size="sm">
        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
        Open their dashboard (read-only)
      </Button>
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

/** Link the shop to its WhatsApp number (the Phone number ID from Meta), or unlink it. */
export function WhatsAppNumberForm({ id, current }: { id: string; current: string | null }) {
  const { state, pending, onSubmit } = useActionForm(setWhatsAppNumber);
  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field label="Phone number ID" htmlFor={`wa-${id}`} hint="From Meta: WhatsApp → API Setup. Leave empty to unlink.">
        <Input id={`wa-${id}`} name="phone_number_id" defaultValue={current ?? ""} inputMode="numeric" maxLength={40} />
      </Field>
      <Field label="Reason" htmlFor={`wa-reason-${id}`}>
        <Input id={`wa-reason-${id}`} name="reason" maxLength={500} required />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Saving" size="sm">
          Save
        </SubmitButton>
        <FormStatus state={state} successLabel="Saved and logged" />
      </div>
    </form>
  );
}

/** Link the shop to the Twilio number that answers its calls, or unlink it. */
export function VoiceNumberForm({ id, current }: { id: string; current: string | null }) {
  const { state, pending, onSubmit } = useActionForm(setVoiceNumber);
  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <input type="hidden" name="id" value={id} />
      <Field label="Twilio number" htmlFor={`voice-${id}`} hint="International format, e.g. +447700900123. Leave empty to unlink.">
        <Input id={`voice-${id}`} name="number" defaultValue={current ?? ""} inputMode="tel" maxLength={20} />
      </Field>
      <Field label="Reason" htmlFor={`voice-reason-${id}`}>
        <Input id={`voice-reason-${id}`} name="reason" maxLength={500} required />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending} pendingLabel="Saving" size="sm">
          Save
        </SubmitButton>
        <FormStatus state={state} successLabel="Saved and logged" />
      </div>
    </form>
  );
}
