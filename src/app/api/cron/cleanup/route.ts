import { deleteOldVoiceNotes, isCronAuthorized } from "@/lib/maintenance/cleanup";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { processAllShops } from "@/lib/zatca/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** Nightly maintenance, run by Vercel Cron (see vercel.json). Deletes voice notes older than 90 days and sends any ZATCA receipts still waiting. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return json(401, { error: "Not allowed." });
  const db = getSupabaseAdmin();
  if (!db) return json(503, { error: "Database isn't configured." });
  try {
    const voiceNotesDeleted = await deleteOldVoiceNotes(db);
    // Anything ZATCA didn't get straight away (offline, timeouts) is sent now, inside its 24 hours.
    const zatcaReported = await processAllShops(db).catch((e) => (console.error("zatca", e), -1));
    return json(200, { ok: true, voiceNotesDeleted, zatcaReported });
  } catch (e) {
    console.error("cleanup failed", e);
    return json(500, { error: "Cleanup failed. It will try again tomorrow." });
  }
}
