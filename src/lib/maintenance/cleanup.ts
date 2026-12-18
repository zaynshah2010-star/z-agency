import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VOICE_BUCKET } from "@/lib/feedback/voice";

/** Voice notes are kept this long; their text version stays with the feedback. */
export const VOICE_KEEP_DAYS = 90;

/**
 * Only Vercel Cron may run maintenance. Vercel sends `Authorization: Bearer <CRON_SECRET>`.
 * With no secret set, nothing is allowed.
 */
export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  const s = secret?.trim();
  if (!s || s.length < 16 || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${s}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Deletes voice-note audio older than VOICE_KEEP_DAYS. The file goes first, then the row forgets it,
 * so a run that stops halfway is finished by the next one (removing a missing file isn't an error).
 */
export async function deleteOldVoiceNotes(db: SupabaseClient, now = new Date(), batch = 200, maxBatches = 10): Promise<number> {
  const cutoff = new Date(now.getTime() - VOICE_KEEP_DAYS * 864e5).toISOString();
  let deleted = 0;
  for (let i = 0; i < maxBatches; i++) {
    const { data, error } = await db
      .from("feedback")
      .select("id, voice_path")
      .not("voice_path", "is", null)
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(batch);
    if (error) throw new Error(`Couldn't list old voice notes: ${error.message}`);
    const rows = (data ?? []) as { id: string; voice_path: string }[];
    if (rows.length === 0) break;

    const removed = await db.storage.from(VOICE_BUCKET).remove(rows.map((r) => r.voice_path));
    if (removed.error) throw new Error(`Couldn't delete voice files: ${removed.error.message}`);

    const ids = rows.map((r) => r.id);
    const updated = await db.from("feedback").update({ voice_path: null, voice_seconds: null }).in("id", ids);
    if (updated.error) throw new Error(`Couldn't update feedback: ${updated.error.message}`);

    deleted += rows.length;
    if (rows.length < batch) break;
  }
  return deleted;
}
