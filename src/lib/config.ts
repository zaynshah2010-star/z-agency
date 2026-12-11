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
  /** Longest reply the model may generate (a non-English reply also carries its English translation). */
  maxOutputTokens: 800,
  /** How long to wait for Groq before falling back. */
  aiTimeoutMs: 15_000,
  /** Per visitor, per shop. */
  chatRateLimit: { limit: 15, windowSeconds: 60 },
  contactRateLimit: { limit: 5, windowSeconds: 600 },
} as const;

/** Used only when GROQ_MODEL is not set. Groq's recommended general model since Llama 3.3 70B was retired. */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * Groq models that have been shut down, and Groq's recommended replacement. A GROQ_MODEL set to one of
 * these keeps working instead of silently falling back on every message.
 */
export const RETIRED_GROQ_MODELS: Record<string, string> = {
  "llama-3.3-70b-versatile": "openai/gpt-oss-120b",
  "llama-3.1-8b-instant": "openai/gpt-oss-20b",
  "qwen/qwen3-32b": "openai/gpt-oss-120b",
  "meta-llama/llama-4-scout-17b-16e-instruct": "openai/gpt-oss-120b",
  "deepseek-r1-distill-llama-70b": "openai/gpt-oss-120b",
  "llama3-70b-8192": "openai/gpt-oss-120b",
  "llama3-8b-8192": "openai/gpt-oss-20b",
};

export const SUGGESTED_QUESTIONS = [
  "What are your prices?",
  "What services do you offer?",
  "What time do you close?",
  "Where are you located?",
  "How can I book an appointment?",
] as const;
