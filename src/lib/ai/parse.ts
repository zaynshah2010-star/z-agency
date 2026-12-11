import { isHandoverReason, type HandoverReason } from "./types";

export interface ModelOutput {
  reply: string;
  handover: boolean;
  handoverReason: HandoverReason | null;
  understood: boolean;
  /** English translation of a non-English reply, used only to check it. */
  replyEn: string | null;
}

const MAX_REPLY = 1200;

/** Parse the model's JSON answer, tolerating code fences or stray text around it. */
export function parseModelOutput(raw: string): ModelOutput {
  const text = raw.trim();
  const candidates = [text];
  const block = text.match(/\{[\s\S]*\}/);
  if (block && block[0] !== text) candidates.push(block[0]);

  for (const candidate of candidates) {
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown>;
      if (obj && typeof obj.reply === "string" && obj.reply.trim()) {
        return {
          reply: obj.reply.trim().slice(0, MAX_REPLY),
          handover: obj.handover === true,
          handoverReason: isHandoverReason(obj.handover_reason) ? obj.handover_reason : null,
          understood: obj.understood !== false,
          replyEn: typeof obj.reply_en === "string" && obj.reply_en.trim() ? obj.reply_en.trim().slice(0, MAX_REPLY * 2) : null,
        };
      }
    } catch {
      // try the next candidate
    }
  }

  // Never show raw JSON-looking text to a customer.
  if (text.startsWith("{") || text.startsWith("```")) {
    throw new Error("Model returned malformed JSON");
  }
  return { reply: text.slice(0, MAX_REPLY), handover: false, handoverReason: null, understood: true, replyEn: null };
}
