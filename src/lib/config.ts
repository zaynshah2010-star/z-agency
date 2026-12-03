/** Central limits and defaults. Tune here rather than in individual modules. */
export const LIMITS = {
  /** Longest customer message accepted (characters). */
  maxMessageLength: 1000,
  /** Largest raw request body accepted by the chat API (bytes). */
  maxRequestBytes: 8_000,
  /** Previous messages sent to the model as context. */
  maxHistoryMessages: 12,
  /** Hard cap on messages stored per conversation. */
  maxConversationMessages: 200,
  /** Longest reply the model may generate. */
  maxOutputTokens: 450,
  /** How long to wait for Groq before falling back. */
  aiTimeoutMs: 15_000,
  /** Per visitor, per shop. */
  chatRateLimit: { limit: 15, windowSeconds: 60 },
  contactRateLimit: { limit: 5, windowSeconds: 600 },
} as const;

/** Used only when GROQ_MODEL is not set. */
export const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";

export const SUGGESTED_QUESTIONS = [
  "What are your prices?",
  "What services do you offer?",
  "What time do you close?",
  "Where are you located?",
  "How can I book an appointment?",
] as const;
