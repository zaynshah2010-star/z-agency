import type { Metadata } from "next";
import { TillScreen } from "@/components/takings/till-screen";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loadTill, todayByBarber } from "@/lib/takings/till";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Till", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The shop tablet's screen. The link itself is the key, so it never appears in search or referrers. */
export default async function TillPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getSupabaseAdmin();
  const till = db ? await loadTill(db, token) : null;
  if (!db || !till) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-xl font-medium text-chalk">This till link isn’t active</h1>
          <p className="mt-2 text-sm text-mute">Ask the shop owner for a new link from Zagency → Takings.</p>
        </div>
      </main>
    );
  }
  const today = await todayByBarber(db, till);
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
