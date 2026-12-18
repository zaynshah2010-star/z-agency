"use client";

import Link from "next/link";
import { updateAiSettings } from "@/app/dashboard/actions";
import { FormStatus, SubmitButton, useActionForm } from "@/components/ui/action-form";
import { Field, Input, Switch, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import type { AiSettingsRow } from "@/lib/db/types";
import type { Tone } from "@/lib/knowledge/types";
import { cn } from "@/lib/utils";
import { useDashT } from "@/components/dashboard/dash-lang";

const TONE_OPTIONS: Array<{ value: Tone; label: string; sample: string }> = [
  { value: "friendly", label: "Friendly", sample: "Hiya! A skin fade's £25. Want the booking link?" },
  { value: "professional", label: "Professional", sample: "A skin fade is £25. You can book online here." },
  { value: "relaxed", label: "Relaxed", sample: "Skin fade's £25, mate. Booking link's below." },
];

export function AiSettingsForm({ settings, alertsIncluded = true }: { settings: AiSettingsRow; alertsIncluded?: boolean }) {
  const { t } = useDashT();
  const { state, pending, onSubmit } = useActionForm(updateAiSettings);

  return (
    <form onSubmit={onSubmit} className="space-y-8" noValidate>
      <Panel>
        <Switch
          id="assistant_enabled"
          name="assistant_enabled"
          defaultChecked={settings.assistant_enabled}
          label={t("Website assistant")}
          description={t("When it's off, the chat button disappears from your chat page and website.")}
        />
      </Panel>

      <Panel title={t("How it talks")}>
        <div className="space-y-6">
          <Field label={t("Welcome message")} htmlFor="welcome_message" hint={t("The first thing customers see when they open the chat.")}>
            <Textarea id="welcome_message" name="welcome_message" defaultValue={settings.welcome_message} required maxLength={500} rows={2} />
          </Field>

          <fieldset>
            <legend className="text-[13px] font-medium text-soft">{t("Tone")}</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {TONE_OPTIONS.map((o) => (
                <label key={o.value} className="cursor-pointer">
                  <input type="radio" name="tone" value={o.value} defaultChecked={settings.tone === o.value} className="peer sr-only" />
                  <span
                    className={cn(
                      "block h-full rounded-xl border border-line bg-ink/50 p-4 transition-colors",
                      "hover:border-line-strong peer-checked:border-brass/70 peer-checked:bg-brass/[0.06] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass",
                    )}
                  >
                    <span className="block text-sm font-medium text-chalk">{t(o.label)}</span>
                    <span className="mt-1.5 block text-[13px] leading-relaxed text-mute">“{t(o.sample)}”</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <Field
            label={t("Extra instructions")}
            htmlFor="custom_instructions"
            hint={t("Style notes and shop-specific guidance, e.g. “Mention we're cash only on Sundays.” These can't override the safety rules.")}
          >
            <Textarea id="custom_instructions" name="custom_instructions" defaultValue={settings.custom_instructions ?? ""} maxLength={2000} rows={4} />
          </Field>
        </div>
      </Panel>

      <Panel title={t("Handover alerts")} description={t("Optional. Get a message in Slack, Discord, Zapier or Make when a customer needs you.")}>
        {!alertsIncluded ? (
          <p className="text-sm leading-relaxed text-mute">
            Alerts come with human handover on Growth and Complete.{" "}
            <Link href="/dashboard/package" className="text-brass hover:underline">
              {t("See packages")}
            </Link>
          </p>
        ) : (
        <Field
          label={t("Webhook URL")}
          htmlFor="handover_webhook_url"
          hint={t("Without one, handovers still appear in your dashboard. The assistant only tells customers the team was alerted when the alert actually went through.")}
        >
          <Input id="handover_webhook_url" name="handover_webhook_url" type="url" inputMode="url" defaultValue={settings.handover_webhook_url ?? ""} placeholder="https://hooks.slack.com/services/…" />
        </Field>
        )}
      </Panel>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-4 rounded-2xl border border-line bg-charcoal/95 px-5 py-3 backdrop-blur">
        <FormStatus state={state} />
        <SubmitButton pending={pending}>{t("Save settings")}</SubmitButton>
      </div>
    </form>
  );
}
