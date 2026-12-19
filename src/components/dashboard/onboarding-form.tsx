"use client";

import { useState } from "react";
import { createBusiness } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { COUNTRIES, COUNTRY_CODES } from "@/lib/knowledge/country";
import { slugify } from "@/lib/utils";
import { useDashT } from "@/components/dashboard/dash-lang";

export function OnboardingForm({ appUrl }: { appUrl: string }) {
  const { t } = useDashT();
  const { state, pending, onSubmit } = useActionForm(createBusiness);
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <Field label={t("Shop name")} htmlFor="business_name">
        <Input
          id="business_name"
          name="business_name"
          required
          maxLength={120}
          placeholder={t("Fade & Co Barbers")}
          onChange={(e) => {
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
        />
      </Field>
      <Field
        label={t("Chat link")}
        htmlFor="slug"
        hint={
          <>
            {t("Your chat page will live at")} <span className="text-soft">{`${appUrl.replace(/^https?:\/\//, "")}/b/${slug || t("your-shop")}`}</span>
          </>
        }
      >
        <Input
          id="slug"
          name="slug"
          required
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
          }}
          placeholder="fade-and-co"
          maxLength={48}
        />
      </Field>
      <Field label={t("Country")} htmlFor="country" hint={t("Sets the currency for your prices and the assistant's local time.")}>
        <Select id="country" name="country" defaultValue="GB">
          {COUNTRY_CODES.map((c) => (
            <option key={c} value={c}>
              {COUNTRIES[c].name} ({COUNTRIES[c].currency})
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Shop phone number")} htmlFor="phone" hint={t("Optional. Shared with customers when the assistant can't help.")}>
        <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="0113 496 0123" maxLength={40} />
      </Field>
      <Field label={t("Booking link")} htmlFor="booking_url" hint={t("Optional. Your Fresha, Booksy or other booking page, starting with https://")}>
        <Input id="booking_url" name="booking_url" type="url" inputMode="url" placeholder="https://" />
      </Field>
      <FormStatus state={state} />
      <SubmitButton pending={pending} pendingLabel="Creating" size="lg" className="w-full" icon="save">
        {t("Create my shop")}
      </SubmitButton>
    </form>
  );
}
