"use client";

import { useState } from "react";
import { updateBusiness } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input, inputClass, Select, Textarea } from "@/components/ui/form";
import { COUNTRIES, COUNTRY_CODES } from "@/lib/knowledge/country";
import { Panel } from "@/components/ui/panel";
import type { BusinessRow } from "@/lib/db/types";
import { DAY_KEYS, DAY_LABELS, type DayKey, type OpeningHours } from "@/lib/knowledge/types";
import { cn } from "@/lib/utils";

function HoursEditor({ initial }: { initial: OpeningHours }) {
  const [closed, setClosed] = useState<Record<DayKey, boolean>>(
    () => Object.fromEntries(DAY_KEYS.map((d) => [d, initial[d]?.closed ?? false])) as Record<DayKey, boolean>,
  );

  return (
    <div className="divide-y divide-line">
      {DAY_KEYS.map((day) => {
        const h = initial[day];
        const isClosed = closed[day];
        return (
          <div key={day} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[140px_1fr_auto]">
            <span className="text-sm font-medium text-chalk">{DAY_LABELS[day]}</span>
            <div className={cn("col-span-2 flex items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1", isClosed && "opacity-40")}>
              <label className="sr-only" htmlFor={`hours_${day}_open`}>
                {DAY_LABELS[day]} opening time
              </label>
              <input
                id={`hours_${day}_open`}
                name={`hours_${day}_open`}
                type="time"
                defaultValue={h && !h.closed ? h.open : ""}
                disabled={isClosed}
                className={cn(inputClass, "tnum h-9 w-[120px]")}
              />
              <span className="text-mute" aria-hidden="true">
                –
              </span>
              <label className="sr-only" htmlFor={`hours_${day}_close`}>
                {DAY_LABELS[day]} closing time
              </label>
              <input
                id={`hours_${day}_close`}
                name={`hours_${day}_close`}
                type="time"
                defaultValue={h && !h.closed ? h.close : ""}
                disabled={isClosed}
                className={cn(inputClass, "tnum h-9 w-[120px]")}
              />
            </div>
            <label className="col-start-2 row-start-1 flex cursor-pointer items-center gap-2 text-[13px] text-soft sm:col-start-3">
              <input
                type="checkbox"
                name={`hours_${day}_closed`}
                checked={isClosed}
                onChange={(e) => setClosed((c) => ({ ...c, [day]: e.target.checked }))}
                className="h-4 w-4 rounded border-line-strong accent-[var(--color-brass)]"
              />
              Closed
            </label>
          </div>
        );
      })}
    </div>
  );
}

export function BusinessForm({ business, hours, appUrl }: { business: BusinessRow; hours: OpeningHours; appUrl: string }) {
  const { state, pending, onSubmit } = useActionForm(updateBusiness);

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <Panel title="Shop details" description="The assistant uses these exactly as written.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Shop name" htmlFor="business_name">
            <Input id="business_name" name="business_name" defaultValue={business.business_name} required maxLength={120} />
          </Field>
          <Field label="Chat link" htmlFor="slug" hint={`${appUrl.replace(/^https?:\/\//, "")}/b/…  Changing it breaks old links.`}>
            <Input id="slug" name="slug" defaultValue={business.slug} required maxLength={48} />
          </Field>
          <Field label="Country" htmlFor="country" hint="Sets the currency prices are quoted in and the local time the assistant uses." className="sm:col-span-2">
            <Select id="country" name="country" defaultValue={business.country ?? "GB"}>
              {COUNTRY_CODES.map((c) => (
                <option key={c} value={c}>
                  {COUNTRIES[c].name} ({COUNTRIES[c].currency})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Address" htmlFor="address" className="sm:col-span-2">
            <Input id="address" name="address" defaultValue={business.address ?? ""} maxLength={300} autoComplete="street-address" placeholder="12 Briggate, Leeds LS1 6HD" />
          </Field>
          <Field label="Phone number" htmlFor="phone">
            <Input id="phone" name="phone" type="tel" defaultValue={business.phone ?? ""} maxLength={40} />
          </Field>
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={business.email ?? ""} maxLength={200} />
          </Field>
          <Field label="Booking link" htmlFor="booking_url" hint="The assistant shares this whenever someone wants to book." className="sm:col-span-2">
            <Input id="booking_url" name="booking_url" type="url" inputMode="url" defaultValue={business.booking_url ?? ""} placeholder="https://" />
          </Field>
          <Field
            label="Google review link"
            htmlFor="review_url"
            hint="Optional. Customers who rate their visit 4 or 5 stars are invited to leave a review here."
            className="sm:col-span-2"
          >
            <Input id="review_url" name="review_url" type="url" inputMode="url" defaultValue={business.review_url ?? ""} placeholder="https://g.page/r/…/review" />
          </Field>
        </div>
      </Panel>

      <Panel title="Opening times" description="Leave a day blank if you'd rather the assistant didn't give times for it.">
        <HoursEditor initial={hours} />
      </Panel>

      <Panel title="Policies" description="Cancellations, deposits, lateness, payment methods, kids, walk-ins.">
        <Textarea
          id="policies"
          name="policies"
          aria-label="Policies"
          defaultValue={business.policies ?? ""}
          maxLength={4000}
          rows={5}
          placeholder="Please give 24 hours' notice to cancel. Card and cash accepted."
        />
      </Panel>

      <Panel title="Human contact" description="Who customers are pointed to when the assistant hands over. The assistant can share these details.">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Name" htmlFor="human_contact_name">
            <Input id="human_contact_name" name="human_contact_name" defaultValue={business.human_contact_name ?? ""} maxLength={80} />
          </Field>
          <Field label="Phone" htmlFor="human_contact_phone">
            <Input id="human_contact_phone" name="human_contact_phone" type="tel" defaultValue={business.human_contact_phone ?? ""} maxLength={40} />
          </Field>
          <Field label="Email" htmlFor="human_contact_email">
            <Input id="human_contact_email" name="human_contact_email" type="email" defaultValue={business.human_contact_email ?? ""} maxLength={200} />
          </Field>
        </div>
      </Panel>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-4 rounded-2xl border border-line bg-charcoal/95 px-5 py-3 backdrop-blur">
        <FormStatus state={state} />
        <SubmitButton pending={pending}>Save changes</SubmitButton>
      </div>
    </form>
  );
}
