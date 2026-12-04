import type { StoredMessage } from "../ai/store";
import type { Validated } from "./chat";

export const DEMO_LIMITS = {
  maxMessageLength: 500,
  maxHistory: 10,
  maxHistoryMessageLength: 1200,
  maxRequestBytes: 16_000,
  /** Per visitor. */
  perVisitor: { limit: 20, windowSeconds: 600 },
  /** Across everyone, to cap AI costs if the demo is hammered. */
  global: { limit: 1500, windowSeconds: 86_400 },
} as const;

export interface DemoChatRequest {
  message: string;
  history: StoredMessage[];
  unclearCount: number;
}

export function validateDemoChatRequest(body: unknown): Validated<DemoChatRequest> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request.", status: 400 };
  const b = body as Record<string, unknown>;

  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message) return { ok: false, error: "Type a question first.", status: 400 };
  if (message.length > DEMO_LIMITS.maxMessageLength) {
    return { ok: false, error: `Please keep demo questions under ${DEMO_LIMITS.maxMessageLength} characters.`, status: 400 };
  }

  const rawHistory = Array.isArray(b.history) ? b.history.slice(-DEMO_LIMITS.maxHistory) : [];
  const history: StoredMessage[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== "object") continue;
    const { role, text } = item as Record<string, unknown>;
    if ((role !== "customer" && role !== "assistant") || typeof text !== "string") continue;
    const t = text.trim().slice(0, DEMO_LIMITS.maxHistoryMessageLength);
    if (t) history.push({ sender: role, message: t });
  }

  const unclear = typeof b.unclearCount === "number" && Number.isFinite(b.unclearCount) ? Math.trunc(b.unclearCount) : 0;
  return { ok: true, value: { message, history, unclearCount: Math.min(Math.max(unclear, 0), 3) } };
}
