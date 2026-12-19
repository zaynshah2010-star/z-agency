import { AiSettingsForm } from "@/components/dashboard/ai-settings-form";
import { CopyField } from "@/components/ui/copy-button";
import { PageHeader, Panel } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import type { AiSettingsRow } from "@/lib/db/types";
import { getAppUrl } from "@/lib/env";
import { formatDateTime } from "@/lib/time";
import { getDashT } from "@/lib/i18n/dash-server";

export const metadata = { title: "Assistant" };

export default async function SettingsPage() {
  const { supabase, business, access, allowed } = await requireArea("ai_settings");
  if (!allowed) return <AreaLocked title="Assistant" status={access.status} />;
  const { limits } = access;
  const { t, locale } = await getDashT();
  const { data, error } = await supabase.from("ai_settings").select("*").eq("business_id", business.id).maybeSingle();
  if (error) throw new Error(error.message);
  // When did platform support open this shop's dashboard, and why? (Always visible to the owner.)
  const { data: supportLog } = await supabase.rpc("my_support_access_log");
  const accessLog = (supportLog ?? []) as Array<{ opened_at: string; expires_at: string; reason: string }>;

  const settings: AiSettingsRow = (data as AiSettingsRow | null) ?? {
    business_id: business.id,
    assistant_enabled: true,
    welcome_message: "Hi! I'm the virtual receptionist. Ask me about prices, opening times, where we are or how to book.",
    tone: "friendly",
    custom_instructions: null,
    handover_webhook_url: null,
  };

  const appUrl = getAppUrl();
  const snippet = `<script src="${appUrl}/widget.js" data-shop="${business.slug}" async></script>`;

  return (
    <>
      <PageHeader page="/dashboard/settings" title={t("Assistant")} description={t("Turn your assistant on or off, and choose how it talks.")} />
      <div className="space-y-8">
        <AiSettingsForm settings={settings} alertsIncluded={limits.humanHandover} />

        <Panel title={t("Put it on your website")} description={t("Paste this just before </body> on any page. The chat button appears in the bottom-right corner.")}>
          <div className="space-y-5">
            <CopyField value={snippet} multiline label={t("Copy code")} />
            <div>
              <p className="mb-2 text-[13px] font-medium text-soft">{t("No website? Share your chat page instead")}</p>
              <CopyField value={`${appUrl}/b/${business.slug}`} label={t("Copy link")} />
            </div>
          </div>
        </Panel>

        <Panel
          title={t("Support access")}
          description={t("Our support team can't see your dashboard or conversations unless they open read-only access with a reason. Every time they do, it's listed here.")}
          bodyClassName={accessLog.length ? "p-0 sm:p-0" : undefined}
        >
          {accessLog.length === 0 ? (
            <p className="text-sm text-mute">{t("Support has never opened your account.")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {accessLog.map((a) => (
                <li key={a.opened_at} className="px-5 py-3.5 text-sm sm:px-6">
                  <p className="text-chalk">“{a.reason}”</p>
                  <p className="mt-0.5 text-xs text-mute">
                    {t("Opened {date}, for 30 minutes", { date: formatDateTime(a.opened_at, locale) })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
