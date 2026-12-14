"use client";

import { Pencil, Scissors } from "lucide-react";
import { useState } from "react";
import { deleteService, saveService } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Field, Input, Textarea } from "@/components/ui/form";
import { EmptyState, Panel } from "@/components/ui/panel";
import { toNumberOrNull, type ServiceRow } from "@/lib/db/types";
import { formatDuration } from "@/lib/knowledge/format";
import { ServicePrice } from "@/components/ui/money";
import { currencyLabel, type CountryCode } from "@/lib/knowledge/country";

function ServiceForm({ service, onDone, country }: { service?: ServiceRow; onDone?: () => void; country: CountryCode }) {
  const { state, pending, onSubmit, formRef } = useActionForm(saveService, { resetOnSuccess: !service, onSuccess: onDone });
  const key = service?.id ?? "new";
  const price = toNumberOrNull(service?.price ?? null);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_130px_130px]">
        <Field label="Service" htmlFor={`name-${key}`}>
          <Input id={`name-${key}`} name="service_name" defaultValue={service?.service_name} required maxLength={120} placeholder="Skin fade" />
        </Field>
        <Field label={`Price (${currencyLabel(country)})`} htmlFor={`price-${key}`}>
          <Input id={`price-${key}`} name="price" inputMode="decimal" defaultValue={price ?? ""} placeholder="25" className="tnum" />
        </Field>
        <Field label="Minutes" htmlFor={`dur-${key}`}>
          <Input id={`dur-${key}`} name="duration_minutes" inputMode="numeric" defaultValue={service?.duration_minutes ?? ""} placeholder="45" className="tnum" />
        </Field>
      </div>
      <Field label="Description" htmlFor={`desc-${key}`} hint="Optional. One line on what's included.">
        <Textarea id={`desc-${key}`} name="description" defaultValue={service?.description ?? ""} maxLength={500} rows={2} className="min-h-0" />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-soft">
          <input type="checkbox" name="price_from" defaultChecked={service?.price_from} className="h-4 w-4 accent-[var(--color-brass)]" />
          Price is a starting price (“from {currencyLabel(country)}…”)
        </label>
        <div className="flex items-center gap-3">
          <FormStatus state={state} successLabel={service ? "Saved" : "Added"} />
          {onDone && service ? (
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          ) : null}
          <SubmitButton pending={pending} variant={service ? "primary" : "secondary"}>
            {service ? "Save" : "Add service"}
          </SubmitButton>
        </div>
      </div>
      <p className="text-xs text-mute">Leave the price empty if it varies. The assistant will say it doesn't have a set price rather than guess.</p>
    </form>
  );
}

function ServiceItem({ service, country }: { service: ServiceRow; country: CountryCode }) {
  const [editing, setEditing] = useState(false);
  const amount = toNumberOrNull(service.price);
  const price = amount === null ? null : <ServicePrice price={amount} priceFrom={service.price_from} country={country} />;

  if (editing) {
    return (
      <li className="bg-graphite/40 px-5 py-5 sm:px-6">
        <ServiceForm service={service} country={country} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <p className="truncate text-[15px] font-medium text-chalk">{service.service_name}</p>
          <span className="hidden h-px flex-1 border-b border-dotted border-line-strong sm:block" aria-hidden="true" />
          <p className="type-display tnum shrink-0 text-[16px] text-brass">{price ?? <span className="font-sans text-[13px] font-normal text-mute">No set price</span>}</p>
        </div>
        <p className="mt-0.5 truncate text-[13px] text-mute">{[formatDuration(service.duration_minutes), service.description].filter(Boolean).join(". ") || " "}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)} aria-label={`Edit ${service.service_name}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </Button>
        <ConfirmDelete action={deleteService} id={service.id} />
      </div>
    </li>
  );
}

export function ServiceManager({ services, country = "GB" }: { services: ServiceRow[]; country?: CountryCode }) {
  return (
    <div className="space-y-8">
      <Panel title="Add a service">
        <ServiceForm country={country} />
      </Panel>
      <Panel title="Price list" description={`${services.length} ${services.length === 1 ? "service" : "services"}`} bodyClassName="p-0 sm:p-0">
        {services.length === 0 ? (
          <EmptyState icon={<Scissors className="h-7 w-7" />} title="No services yet">
            Until you add some, the assistant will tell customers it doesn't have a price list.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {services.map((s) => (
              <ServiceItem key={s.id} service={s} country={country} />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
