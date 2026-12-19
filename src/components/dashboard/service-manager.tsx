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
import { ServiceIcon } from "@/components/takings/service-icon";
import { guessServiceIcon, isServiceIcon, SERVICE_ICON_LABEL, SERVICE_ICONS } from "@/lib/takings/service-icons";
import { parseServiceNames } from "@/lib/i18n/service-names";
import { useDashT } from "@/components/dashboard/dash-lang";

const NAME_FIELDS = [
  { key: "en", label: "English", dir: "ltr" },
  { key: "ar", label: "العربية", dir: "rtl" },
  { key: "ur", label: "اردو", dir: "rtl" },
  { key: "hi", label: "हिन्दी", dir: "ltr" },
] as const;

function IconPicker({ service, formKey }: { service?: ServiceRow; formKey: string }) {
  const { t } = useDashT();
  const saved = service?.icon;
  const current = isServiceIcon(saved) ? saved : "auto";
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium text-soft">{t("Picture on the till")}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        <label className="cursor-pointer">
          <input type="radio" name="icon" value="auto" defaultChecked={current === "auto"} className="peer sr-only" id={`icon-${formKey}-auto`} />
          <span className="flex h-full flex-col items-center justify-center gap-1 rounded-lg border border-line-strong px-1 py-2 text-center text-[11.5px] text-soft peer-checked:border-brass peer-checked:bg-brass/10 peer-checked:text-chalk peer-focus-visible:ring-2 peer-focus-visible:ring-brass/60">
            <span className="text-[13px] font-medium">{t("Auto")}</span>
            {t("from the name")}
          </span>
        </label>
        {SERVICE_ICONS.map((k) => (
          <label key={k} className="cursor-pointer" title={t(SERVICE_ICON_LABEL[k])}>
            <input type="radio" name="icon" value={k} defaultChecked={current === k} className="peer sr-only" id={`icon-${formKey}-${k}`} />
            <span className="flex flex-col items-center gap-1 rounded-lg border border-line-strong px-1 py-2 text-[11.5px] text-soft peer-checked:border-brass peer-checked:bg-brass/10 peer-checked:text-chalk peer-focus-visible:ring-2 peer-focus-visible:ring-brass/60">
              <ServiceIcon kind={k} className="h-8 w-8 text-brass" />
              {t(SERVICE_ICON_LABEL[k])}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NameFields({ service, formKey }: { service?: ServiceRow; formKey: string }) {
  const { t } = useDashT();
  const names = parseServiceNames(service?.name_i18n);
  return (
    <details className="rounded-lg border border-line px-4 py-3">
      <summary className="cursor-pointer text-[13px] font-medium text-soft">{t("Name on the till in other languages")}</summary>
      <p className="mt-2 text-xs text-mute">{t("Leave these blank and Zagency fills them in for you. Type in a box only to correct it.")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {NAME_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={`n-${f.key}-${formKey}`}>
            <Input id={`n-${f.key}-${formKey}`} name={`name_${f.key}`} dir={f.dir} maxLength={120} placeholder={names[f.key] ?? t("Filled in automatically")} />
          </Field>
        ))}
      </div>
    </details>
  );
}

function ServiceForm({ service, onDone, country }: { service?: ServiceRow; onDone?: () => void; country: CountryCode }) {
  const { t } = useDashT();
  const { state, pending, onSubmit, formRef } = useActionForm(saveService, { resetOnSuccess: !service, onSuccess: onDone });
  const key = service?.id ?? "new";
  const price = toNumberOrNull(service?.price ?? null);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      {service ? <input type="hidden" name="id" value={service.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_130px_130px]">
        <Field label={t("Service")} htmlFor={`name-${key}`}>
          <Input id={`name-${key}`} name="service_name" defaultValue={service?.service_name} required maxLength={120} placeholder={t("Skin fade")} />
        </Field>
        <Field label={t("Price ({currency})", { currency: currencyLabel(country) })} htmlFor={`price-${key}`}>
          <Input id={`price-${key}`} name="price" inputMode="decimal" defaultValue={price ?? ""} placeholder="25" className="tnum" />
        </Field>
        <Field label={t("Minutes")} htmlFor={`dur-${key}`}>
          <Input id={`dur-${key}`} name="duration_minutes" inputMode="numeric" defaultValue={service?.duration_minutes ?? ""} placeholder="45" className="tnum" />
        </Field>
      </div>
      <IconPicker service={service} formKey={key} />
      <NameFields service={service} formKey={key} />
      <Field label={t("Description")} htmlFor={`desc-${key}`} hint={t("Optional. One line on what's included.")}>
        <Textarea id={`desc-${key}`} name="description" defaultValue={service?.description ?? ""} maxLength={500} rows={2} className="min-h-0" />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-soft">
          <input type="checkbox" name="price_from" defaultChecked={service?.price_from} className="h-4 w-4 accent-[var(--color-brass)]" />
          {t("Price is a starting price (“from {currency}…”)", { currency: currencyLabel(country) })}
        </label>
        <div className="flex items-center gap-3">
          <FormStatus state={state} successLabel={service ? "Saved" : "Added"} />
          {onDone && service ? (
            <Button variant="ghost" onClick={onDone}>
              {t("Cancel")}
            </Button>
          ) : null}
          <SubmitButton pending={pending} variant={service ? "primary" : "secondary"} icon={service ? "save" : "add"}>
            {service ? t("Save") : t("Add service")}
          </SubmitButton>
        </div>
      </div>
      <p className="text-xs text-mute">{t("Leave the price empty if it varies. The assistant will say it doesn't have a set price rather than guess.")}</p>
    </form>
  );
}

function ServiceItem({ service, country }: { service: ServiceRow; country: CountryCode }) {
  const { t } = useDashT();
  const [editing, setEditing] = useState(false);
  const amount = toNumberOrNull(service.price);
  const price = amount === null ? null : <ServicePrice price={amount} priceFrom={service.price_from} country={country} />;
  const names = parseServiceNames(service.name_i18n);
  const translated = (["ar", "ur", "hi"] as const).map((l) => names[l]).filter((n): n is string => !!n);

  if (editing) {
    return (
      <li className="bg-graphite/40 px-5 py-5 sm:px-6">
        <ServiceForm service={service} country={country} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brass/10 text-brass">
        <ServiceIcon kind={isServiceIcon(service.icon) ? service.icon : guessServiceIcon(service.service_name)} className="h-7 w-7" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <p className="truncate text-[15px] font-medium text-chalk">{service.service_name}</p>
          <span className="hidden h-px flex-1 border-b border-dotted border-line-strong sm:block" aria-hidden="true" />
          <p className="type-display tnum shrink-0 text-[16px] text-brass">{price ?? <span className="font-sans text-[13px] font-normal text-mute">{t("No set price")}</span>}</p>
        </div>
        <p className="mt-0.5 truncate text-[13px] text-mute">{[formatDuration(service.duration_minutes), service.description].filter(Boolean).join(". ") || " "}</p>
        {translated.length > 0 ? (
          <p className="mt-0.5 truncate text-[12.5px] text-mute" dir="auto">
            {translated.join("  ·  ")}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)} aria-label={`${t("Edit")}: ${service.service_name}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Edit")}
        </Button>
        <ConfirmDelete action={deleteService} id={service.id} />
      </div>
    </li>
  );
}

export function ServiceManager({ services, country = "GB" }: { services: ServiceRow[]; country?: CountryCode }) {
  const { t } = useDashT();
  return (
    <div className="space-y-8">
      <Panel title={t("Add a service")}>
        <ServiceForm country={country} />
      </Panel>
      <Panel title={t("Price list")} description={services.length === 1 ? t("1 service") : t("{n} services", { n: services.length })} bodyClassName="p-0 sm:p-0">
        {services.length === 0 ? (
          <EmptyState icon={<Scissors className="h-7 w-7" />} title={t("No services yet")}>
            {t("Until you add some, the assistant will tell customers it doesn't have a price list.")}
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
