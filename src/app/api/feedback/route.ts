import { after } from "next/server";
import { parseFeedback, submitFeedback, transcribeAndSave } from "@/lib/feedback/service";
import { parseVoice, VOICE_MAX_BYTES, type VoiceFile } from "@/lib/feedback/voice";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const TOO_LONG = "That voice note is too long. Please keep it under a minute.";

/**
 * A customer rates their visit. Public, so it's rate limited and only ever adds a row for that shop.
 * Plain ratings come as JSON; a rating with a voice note comes as a form upload.
 */
export async function POST(request: Request) {
  const db = getSupabaseAdmin();
  if (!db) return json(503, { error: "Feedback isn't available right now." });

  let body: unknown;
  let voice: VoiceFile | null = null;
  if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    if (Number(request.headers.get("content-length") ?? "0") > VOICE_MAX_BYTES + 64_000) return json(413, { error: TOO_LONG });
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json(400, { error: "Invalid request." });
    }
    const field = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : undefined;
    };
    body = { slug: field("slug"), paymentId: field("paymentId"), staffId: field("staffId"), rating: field("rating"), comment: field("comment"), lang: field("lang") };
    const file = form.get("voice");
    if (file && typeof file !== "string") {
      if (file.size > VOICE_MAX_BYTES) return json(413, { error: TOO_LONG });
      const v = parseVoice(new Uint8Array(await file.arrayBuffer()), field("voiceSeconds"));
      if (!v.ok) return json(400, { error: v.error });
      voice = v.value;
    }
  } else {
    const raw = await request.text().catch(() => "");
    if (raw.length > 4000) return json(413, { error: "That's too long." });
    try {
      body = JSON.parse(raw || "{}");
    } catch {
      return json(400, { error: "Invalid request." });
    }
  }

  const parsed = parseFeedback(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  if (!(await rateLimit(`feedback:${clientKey(request)}`, 6, 600, db))) return json(429, { error: "Thanks! You've sent a lot of feedback. Try again later." });
  const result = await submitFeedback(db, { ...parsed.value, voice });
  if (!result.ok) return json(result.status, { error: result.error });

  // The text version is made after the customer has their reply, so they don't wait for it.
  const note = voice;
  if (note && result.hasVoice) after(() => transcribeAndSave(db, result.feedbackId, note, process.env.GROQ_API_KEY?.trim()));
  return json(200, { ok: true, reviewUrl: result.reviewUrl });
}
