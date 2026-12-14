"use client";

import { addStaff, deleteStaff } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Input } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import type { StaffRow } from "@/lib/db/types";

export function StaffManager({ staff }: { staff: StaffRow[] }) {
  const { state, pending, onSubmit, formRef } = useActionForm(addStaff, { resetOnSuccess: true });

  return (
    <Panel title="Team" description="So the assistant can answer “who cuts there?”, and so barbers can pick their name on the till. The assistant won't share anything else about them. Commission is optional and only shown on the till and in Takings.">
      {staff.length > 0 ? (
        <ul className="mb-5 divide-y divide-line border-y border-line">
          {staff.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium text-chalk">{p.name}</p>
                {p.role || p.commission_percent != null ? (
                  <p className="text-[13px] text-mute">
                    {[p.role, p.commission_percent != null ? `${Number(p.commission_percent)}% commission` : null].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
              </div>
              <ConfirmDelete action={deleteStaff} id={p.id} label="Remove" />
            </li>
          ))}
        </ul>
      ) : null}
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
        <Input name="name" aria-label="Name" placeholder="Name" required maxLength={80} className="sm:w-48" />
        <Input name="role" aria-label="Role" placeholder="Role, e.g. Senior barber" maxLength={120} className="sm:flex-1" />
        <Input name="commission_percent" aria-label="Commission percent" placeholder="Commission %" inputMode="decimal" maxLength={6} className="sm:w-36" />
        <SubmitButton pending={pending} variant="secondary" pendingLabel="Adding">
          Add person
        </SubmitButton>
      </form>
      <div className="mt-2 min-h-5">
        <FormStatus state={state} successLabel="Added" />
      </div>
    </Panel>
  );
}
