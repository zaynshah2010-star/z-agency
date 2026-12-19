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
import { useDashT } from "./dash-lang";

function HoursEditor({ initial }: { initial: OpeningHours }) {
  const { t } = useDashT();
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
            <span className="text-sm font-medium text-chalk">{t(DAY_LABELS[day])}</span>
            <div className={cn("col-span-2 flex items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1", isClosed && "opacity-40")}>
              <label className="sr-only" htmlFor={`hours_${day}_open`}>
                {t("{day} opening time", { day: t(DAY_LABELS[day]) })}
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
                {t("{day} closing time", { day: t(DAY_LABELS[day]) })}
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
              {t("Closed")}
            </label>
          </div>
        );
      })}
    </div>
  );
}

export function BusinessForm({ business, hours, appUrl }: { business: BusinessRow; hours: OpeningHours; appUrl: string }) {
  const { state, pending, onSubmit } = useActionForm(updateBusiness);
  const { t } = useDashT();

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <Panel title={t("Shop details")} description={t("The assistant uses these exactly as written.")}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Shop name")} htmlFor="business_name">
            <Input id="business_name" name="business_name" defaultValue={business.business_name} required maxLength={120} />
          </Field>
          <Field label={t("Chat link")} htmlFor="slug" hint={`${appUrl.replace(/^https?:\/\//, "")}/b/…  ${t("Changing it breaks old links.")}`}>
            <Input id="slug" name="slug" defaultValue={business.slug} required maxLength={48} />
          </Field>
          <Field label={t("Country")} htmlFor="country" hint={t("Sets the currency prices are quoted in and the local time the assistant uses.")} className="sm:col-span-2">
            <Select id="country" name="country" defaultValue={business.country ?? "GB"}>
              {COUNTRY_CODES.map((c) => (
                <option key={c} value={c}>
                  {t(COUNTRIES[c].name)} ({COUNTRIES[c].currency})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Address")} htmlFor="address" className="sm:col-span-2">
            <Input id="address" name="address" defaultValue={business.address ?? ""} maxLength={300} autoComplete="street-address" placeholder="12 Briggate, Leeds LS1 6HD" />
          </Field>
          <Field label={t("Phone number")} htmlFor="phone">
            <Input id="phone" name="phone" type="tel" defaultValue={business.phone ?? ""} maxLength={40} />
          </Field>
          <Field label={t("Email")} htmlFor="email">
            <Input id="email" name="email" type="email" defaultValue={business.email ?? ""} maxLength={200} />
          </Field>
          <Field label={t("Booking link")} htmlFor="booking_url" hint={t("The assistant shares this whenever someone wants to book.")} className="sm:col-span-2">
            <Input id="booking_url" name="booking_url" type="url" inputMode="url" defaultValue={business.booking_url ?? ""} placeholder="https://" />
          </Field>
          <Field
            label={t("Google review link")}
            htmlFor="review_url"
            hint={t("Optional. Customers who rate their visit 4 or 5 stars are invited to leave a review here.")}
            className="sm:col-span-2"
          >
            <Input id="review_url" name="review_url" type="url" inputMode="url" defaultValue={business.review_url ?? ""} placeholder="https://g.page/r/…/review" />
          </Field>
        </div>
      </Panel>

      <Panel title={t("Opening times")} description={t("Leave a day blank if you'd rather the assistant didn't give times for it.")}>
        <HoursEditor initial={hours} />
      </Panel>

      <Panel title={t("Policies")} description={t("Cancellations, deposits, lateness, payment methods, kids, walk-ins.")}>
        <Textarea
          id="policies"
          name="policies"
          aria-label={t("Policies")}
          defaultValue={business.policies ?? ""}
          maxLength={4000}
          rows={5}
          placeholder="Please give 24 hours' notice to cancel. Card and cash accepted."
        />
      </Panel>

      <Panel title={t("Human contact")} description={t("Who customers are pointed to when the assistant hands over. The assistant can share these details.")}>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={t("Name")} htmlFor="human_contact_name">
            <Input id="human_contact_name" name="human_contact_name" defaultValue={business.human_contact_name ?? ""} maxLength={80} />
          </Field>
          <Field label={t("Phone")} htmlFor="human_contact_phone">
            <Input id="human_contact_phone" name="human_contact_phone" type="tel" defaultValue={business.human_contact_phone ?? ""} maxLength={40} />
          </Field>
          <Field label={t("Email")} htmlFor="human_contact_email">
            <Input id="human_contact_email" name="human_contact_email" type="email" defaultValue={business.human_contact_email ?? ""} maxLength={200} />
          </Field>
        </div>
      </Panel>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-4 rounded-2xl border border-line bg-charcoal/95 px-5 py-3 backdrop-blur">
        <FormStatus state={state} />
        <SubmitButton pending={pending} icon="save">{t("Save changes")}</SubmitButton>
      </div>
    </form>
  );
}
