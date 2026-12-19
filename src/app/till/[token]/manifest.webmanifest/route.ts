import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loadTill } from "@/lib/takings/till";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lets the till be added to the tablet's home screen as its own app that opens full screen,
 * straight onto this shop's till. Only for an active till link.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getSupabaseAdmin();
  const till = db ? await loadTill(db, token) : null;
  if (!till) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const path = `/till/${token}`;
  const manifest = {
    id: path,
    name: `${till.shopName} till`.slice(0, 60),
    short_name: "Till",
    description: "Zagency till",
    start_url: path,
    scope: path,
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#0d0d0e",
    theme_color: "#0d0d0e",
    icons: [
      { src: "/till/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/till/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/till/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
