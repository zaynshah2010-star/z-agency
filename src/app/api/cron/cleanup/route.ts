import { deleteOldVoiceNotes, isCronAuthorized } from "@/lib/maintenance/cleanup";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** Nightly maintenance, run by Vercel Cron (see vercel.json). Deletes voice notes older than 90 days. */
export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) return json(401, { error: "Not allowed." });
  const db = getSupabaseAdmin();
  if (!db) return json(503, { error: "Database isn't configured." });
  try {
    const voiceNotesDeleted = await deleteOldVoiceNotes(db);
    return json(200, { ok: true, voiceNotesDeleted });
  } catch (e) {
    console.error("cleanup failed", e);
    return json(500, { error: "Cleanup failed. It will try again tomorrow." });
  }
}
