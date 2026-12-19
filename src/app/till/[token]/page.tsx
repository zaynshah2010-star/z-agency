import type { Metadata, Viewport } from "next";
import { after } from "next/server";
import { createLlmFromEnv } from "@/lib/ai/llm";
import { hasAllNames, translateServiceName } from "@/lib/i18n/service-names";
import { TillScreen } from "@/components/takings/till-screen";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loadTill, todayByBarber } from "@/lib/takings/till";
import { isTillToken } from "@/lib/takings/token";
import { getDashT } from "@/lib/i18n/dash-server";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#0d0d0e", viewportFit: "cover" };

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "Till",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    // Adding the till to the home screen makes it open full screen, like an app.
    manifest: isTillToken(token) ? `/till/${token}/manifest.webmanifest` : undefined,
    appleWebApp: { capable: true, title: "Till", statusBarStyle: "black-translucent" },
    icons: { apple: "/till/apple-touch-icon.png" },
  };
}

/** The shop tablet's screen. The link itself is the key, so it never appears in search or referrers. */
export default async function TillPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getSupabaseAdmin();
  const till = db ? await loadTill(db, token) : null;
  if (!db || !till) {
    const { t, lang, dir } = await getDashT();
    return (
      <main lang={lang} dir={dir} className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-xl font-medium text-chalk">{t("This till link isn’t active")}</h1>
          <p className="mt-2 text-sm text-mute">{t("Ask the shop owner for a new link from Zagency → Takings.")}</p>
        </div>
      </main>
    );
  }
  const today = await todayByBarber(db, till);
  // Services saved before translations existed get them now, in the background; the next visit shows them.
  const untranslated = till.services.filter((s) => !hasAllNames(s.names)).slice(0, 12);
  if (untranslated.length > 0) {
    after(async () => {
      const llm = createLlmFromEnv();
      for (const s of untranslated) {
        const auto = await translateServiceName(llm, s.name);
        if (auto) await db.from("services").update({ name_i18n: { ...auto, ...s.names } }).eq("id", s.id).eq("business_id", till.businessId);
      }
    });
  }
  return (
    <TillScreen
      token={token}
      shopName={till.shopName}
      country={till.country}
      services={till.services}
      barbers={till.barbers}
      initialToday={today}
    />
  );
}
