/** Voice notes customers can add to their feedback. Stored privately; only the shop's owner can play them. */
export const VOICE_BUCKET = "feedback-voice";
export const VOICE_MAX_BYTES = 2 * 1024 * 1024;
export const VOICE_MAX_SECONDS = 60;

export type VoiceExt = "webm" | "ogg" | "m4a" | "mp3";

export interface VoiceFile {
  bytes: Uint8Array;
  mime: string;
  ext: VoiceExt;
  seconds: number;
}

/** Works out the audio format from the file's first bytes, not from what the browser says it is. */
export function sniffAudio(b: Uint8Array): { mime: string; ext: VoiceExt } | null {
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: "audio/webm", ext: "webm" };
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return { mime: "audio/ogg", ext: "ogg" };
  // MP4 / M4A (Safari records these): "ftyp" at byte 4.
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return { mime: "audio/mp4", ext: "m4a" };
  if ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: "mp3" };
  return null;
}

export function parseVoice(bytes: Uint8Array, secondsRaw: unknown): { ok: true; value: VoiceFile } | { ok: false; error: string } {
  if (bytes.length > VOICE_MAX_BYTES) return { ok: false, error: "That voice note is too long. Please keep it under a minute." };
  const kind = sniffAudio(bytes);
  if (!kind) return { ok: false, error: "That voice note couldn't be read. Please record it again." };
  const n = Math.round(Number(secondsRaw));
  const seconds = Number.isFinite(n) ? Math.min(Math.max(n, 1), VOICE_MAX_SECONDS) : 1;
  return { ok: true, value: { bytes, ...kind, seconds } };
}

const GROQ_TRANSCRIBE_URL = "https://api.groq.com/openai/v1/audio/transcriptions";

/** Turns a voice note into text with Groq's Whisper, in whatever language was spoken. Null if it can't. */
export async function transcribeVoice(voice: VoiceFile, apiKey: string | undefined, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (!apiKey) return null;
  const form = new FormData();
  form.append("file", new Blob([voice.bytes as BlobPart], { type: voice.mime }), `voice.${voice.ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "json");
  try {
    const res = await fetchImpl(GROQ_TRANSCRIBE_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof data?.text === "string" ? data.text.replace(/\s+/g, " ").trim() : "";
    return text ? text.slice(0, 2000) : null;
  } catch {
    return null;
  }
}
