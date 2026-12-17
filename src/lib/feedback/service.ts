import type { SupabaseClient } from "@supabase/supabase-js";
import { isLang, type Lang } from "../i18n/languages";
import { transcribeVoice, VOICE_BUCKET, type VoiceFile } from "./voice";

/** A payment can be rated for this long after it was logged. */
export const FEEDBACK_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FeedbackInput {
  slug: string;
  paymentId: string | null;
  staffId: string | null;
  rating: number;
  comment: string | null;
  lang: Lang;
  /** An optional voice note, already checked by parseVoice. */
  voice?: VoiceFile | null;
}

export function parseFeedback(body: unknown): { ok: true; value: FeedbackInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const slug = typeof b.slug === "string" ? b.slug.trim().toLowerCase() : "";
  if (!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(slug)) return { ok: false, error: "Unknown shop." };
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Choose a rating from 1 to 5." };
  const paymentId = typeof b.paymentId === "string" && b.paymentId ? b.paymentId : null;
  if (paymentId && !UUID.test(paymentId)) return { ok: false, error: "That feedback link isn't valid." };
  const staffId = typeof b.staffId === "string" && b.staffId ? b.staffId : null;
  if (staffId && !UUID.test(staffId)) return { ok: false, error: "Unknown barber." };
  const raw = typeof b.comment === "string" ? b.comment.replace(/\s+/g, " ").trim() : "";
  if (raw.length > 1000) return { ok: false, error: "Please keep it under 1,000 characters." };
  return { ok: true, value: { slug, paymentId, staffId, rating, comment: raw || null, lang: isLang(b.lang) ? b.lang : "en" } };
}

export type FeedbackResult =
  | { ok: true; reviewUrl: string | null; feedbackId: string; hasVoice: boolean }
  | { ok: false; status: 400 | 404 | 409; error: string };

/** Saves a customer's rating. A payment link rates that visit once; the shop link rates the shop. */
export async function submitFeedback(db: SupabaseClient, input: FeedbackInput, now: Date = new Date()): Promise<FeedbackResult> {
  const shop = await db.from("businesses").select("id, suspended, review_url").eq("slug", input.slug).maybeSingle();
  const s = shop.data as { id: string; suspended: boolean; review_url: string | null } | null;
  if (shop.error || !s || s.suspended) return { ok: false, status: 404, error: "This shop isn't taking feedback right now." };

  let staffId: string | null = null;
  let staffName: string | null = null;
  if (input.paymentId) {
    const pay = await db
      .from("payments")
      .select("id, business_id, staff_id, staff_name, created_at, voided_at")
      .eq("id", input.paymentId)
      .maybeSingle();
    const p = pay.data as { business_id: string; staff_id: string | null; staff_name: string | null; created_at: string; voided_at: string | null } | null;
    if (!p || p.business_id !== s.id || p.voided_at || now.getTime() - Date.parse(p.created_at) > FEEDBACK_WINDOW_MS) {
      return { ok: false, status: 404, error: "This feedback link has expired. Thanks anyway!" };
    }
    staffId = p.staff_id;
    staffName = p.staff_name;
  } else if (input.staffId) {
    const st = await db.from("staff").select("id, name").eq("id", input.staffId).eq("business_id", s.id).maybeSingle();
    const row = st.data as { id: string; name: string } | null;
    if (row) {
      staffId = row.id;
      staffName = row.name;
    }
  }

  const id = crypto.randomUUID();
  let voicePath: string | null = null;
  if (input.voice) {
    // Private bucket: only the server (service role) can read or write it.
    voicePath = `${s.id}/${id}.${input.voice.ext}`;
    const up = await db.storage.from(VOICE_BUCKET).upload(voicePath, input.voice.bytes, { contentType: input.voice.mime, upsert: false });
    if (up.error) return { ok: false, status: 400, error: "Couldn't save your voice note. Please try again." };
  }

  const { error } = await db.from("feedback").insert({
    id,
    business_id: s.id,
    payment_id: input.paymentId,
    staff_id: staffId,
    staff_name: staffName,
    rating: input.rating,
    comment: input.comment,
    lang: input.lang,
    voice_path: voicePath,
    voice_seconds: input.voice ? input.voice.seconds : null,
  });
  if (error) {
    if (voicePath) await db.storage.from(VOICE_BUCKET).remove([voicePath]);
    if (error.code === "23505") return { ok: false, status: 409, error: "You've already rated this visit. Thank you!" };
    return { ok: false, status: 400, error: "Couldn't send your feedback. Please try again." };
  }
  return { ok: true, reviewUrl: input.rating >= 4 ? s.review_url : null, feedbackId: id, hasVoice: voicePath !== null };
}

/** Adds a text version of a voice note, so the owner can read it at a glance. Runs after the customer has their reply. */
export async function transcribeAndSave(db: SupabaseClient, feedbackId: string, voice: VoiceFile, apiKey: string | undefined, fetchImpl?: typeof fetch): Promise<string | null> {
  const text = await transcribeVoice(voice, apiKey, fetchImpl);
  if (text) await db.from("feedback").update({ voice_transcript: text }).eq("id", feedbackId);
  return text;
}

export interface FeedbackRecord {
  id: string;
  staff_name: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  read_at: string | null;
  voice_path?: string | null;
  voice_seconds?: number | null;
  voice_transcript?: string | null;
}

export interface FeedbackSummary {
  count: number;
  average: number | null;
  low: FeedbackRecord[];
}

/** Count, average and the unhappy ones (1 or 2 stars), which the owner should see first. */
export function summariseFeedback(rows: FeedbackRecord[]): FeedbackSummary {
  if (rows.length === 0) return { count: 0, average: null, low: [] };
  const avg = rows.reduce((a, r) => a + r.rating, 0) / rows.length;
  return {
    count: rows.length,
    average: Math.round(avg * 10) / 10,
    low: rows.filter((r) => r.rating <= 2).map((r) => ({ ...r, comment: r.comment ?? r.voice_transcript ?? null })),
  };
}
