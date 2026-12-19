"use client";

import { useState } from "react";
import { connectZatca, saveZatcaProfile } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { useDashT } from "./dash-lang";

export interface ZatcaProfileView {
  legal_name: string;
  vat_number: string;
  cr_number: string;
  street: string;
  building: string;
  district: string;
  city: string;
  postal_code: string;
}

export interface ZatcaStatusView {
  env: "sandbox" | "simulation" | "production";
  connected_at: string;
  pending: number;
  rejected: number;
}

const ENV_LABEL = { sandbox: "ZATCA test system", simulation: "ZATCA simulation", production: "ZATCA (live)" } as const;

export function ZatcaPanel({ profile, status }: { profile: ZatcaProfileView | null; status: ZatcaStatusView | null }) {
  const { t, locale } = useDashT();
  const save = useActionForm(saveZatcaProfile);
  const connect = useActionForm(connectZatca);
  const [env, setEnv] = useState<"sandbox" | "simulation" | "production">(status?.env === "production" ? "production" : "sandbox");
  const p = profile;

  return (
    <Panel
      title={t("ZATCA e-invoicing")}
      description={t("For VAT-registered shops. Every sale on the till gets a ZATCA receipt with a QR code, sent to ZATCA automatically.")}
    >
      {status ? (
        <div className={`mb-6 rounded-xl border p-4 text-sm ${status.env === "production" ? "border-sage/40 bg-sage/[0.07]" : "border-brass/40 bg-brass/[0.06]"}`}>
          <p className="font-medium text-chalk">
            {t("Connected to {where}", { where: t(ENV_LABEL[status.env]) })}
            <span className="ms-2 font-normal text-mute">{new Date(status.connected_at).toLocaleDateString(locale)}</span>
          </p>
          {status.env !== "production" ? <p className="mt-1 text-soft">{t("Test receipts only. Nothing is sent to your real ZATCA account.")}</p> : null}
          {status.pending > 0 ? <p className="mt-1 text-soft">{t("{n} receipts waiting to be sent to ZATCA.", { n: status.pending })}</p> : null}
          {status.rejected > 0 ? <p className="mt-1 text-ember">{t("{n} receipts were refused by ZATCA. Contact Zagency support.", { n: status.rejected })}</p> : null}
        </div>
      ) : null}

      <form ref={save.formRef} onSubmit={save.onSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label={t("Legal name (as on your CR)")} htmlFor="z_legal" className="sm:col-span-2">
          <Input id="z_legal" name="legal_name" defaultValue={p?.legal_name ?? ""} maxLength={120} required />
        </Field>
        <Field label={t("VAT number")} htmlFor="z_vat" hint={t("15 digits, starts and ends with 3")}>
          <Input id="z_vat" name="vat_number" inputMode="numeric" dir="ltr" defaultValue={p?.vat_number ?? ""} maxLength={20} required />
        </Field>
        <Field label={t("CR number")} htmlFor="z_cr" hint={t("10 digits")}>
          <Input id="z_cr" name="cr_number" inputMode="numeric" dir="ltr" defaultValue={p?.cr_number ?? ""} maxLength={12} required />
        </Field>
        <Field label={t("Street")} htmlFor="z_street">
          <Input id="z_street" name="street" defaultValue={p?.street ?? ""} maxLength={120} required />
        </Field>
        <Field label={t("Building number")} htmlFor="z_building" hint={t("4 digits, from your national address")}>
          <Input id="z_building" name="building" inputMode="numeric" dir="ltr" defaultValue={p?.building ?? ""} maxLength={4} required />
        </Field>
        <Field label={t("District")} htmlFor="z_district">
          <Input id="z_district" name="district" defaultValue={p?.district ?? ""} maxLength={80} required />
        </Field>
        <Field label={t("City")} htmlFor="z_city">
          <Input id="z_city" name="city" defaultValue={p?.city ?? ""} maxLength={80} required />
        </Field>
        <Field label={t("Postal code")} htmlFor="z_postal">
          <Input id="z_postal" name="postal_code" inputMode="numeric" dir="ltr" defaultValue={p?.postal_code ?? ""} maxLength={5} required />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-2">
          <SubmitButton pending={save.pending} variant="secondary" icon="save">
            {t("Save ZATCA details")}
          </SubmitButton>
          <FormStatus state={save.state} successLabel="Saved" />
        </div>
      </form>

      {p ? (
        <form ref={connect.formRef} onSubmit={connect.onSubmit} className="mt-8 grid gap-4 border-t border-line pt-6 sm:grid-cols-2" noValidate>
          <Field label={t("Connect to")} htmlFor="z_env">
            <Select id="z_env" name="env" value={env} onChange={(e) => setEnv(e.target.value as typeof env)}>
              <option value="sandbox">{t("ZATCA test system (try it first)")}</option>
              <option value="simulation">{t("ZATCA simulation")}</option>
              <option value="production">{t("ZATCA (live)")}</option>
            </Select>
          </Field>
          {env !== "sandbox" ? (
            <Field label={t("One-time code from Fatoora")} htmlFor="z_otp" hint={t("Fatoora portal → Onboard new solution unit → Generate OTP. It lasts one hour.")}>
              <Input id="z_otp" name="otp" inputMode="numeric" dir="ltr" maxLength={6} autoComplete="one-time-code" required />
            </Field>
          ) : (
            <p className="self-end text-[13px] text-mute">{t("No code needed. Receipts go to ZATCA's test system only.")}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <SubmitButton pending={connect.pending} pendingLabel="Connecting" icon="connect">
              {status ? t("Connect again") : t("Connect to ZATCA")}
            </SubmitButton>
            <FormStatus state={connect.state} successLabel="Connected" />
          </div>
          {env === "production" ? (
            <p className="text-[13px] text-mute sm:col-span-2">{t("Connect to live only after your accountant has checked a test receipt.")}</p>
          ) : null}
        </form>
      ) : (
        <p className="mt-6 text-[13px] text-mute">{t("Save your details first, then connect.")}</p>
      )}
    </Panel>
  );
}
