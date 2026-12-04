import { DEFAULT_GROQ_MODEL, LIMITS, RETIRED_GROQ_MODELS } from "../config";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionOptions {
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

/** Any model provider. The receptionist only depends on this interface. */
export interface LlmClient {
  complete(messages: LlmMessage[], options?: CompletionOptions): Promise<string>;
}

export type AiErrorCode = "missing_key" | "timeout" | "rate_limited" | "upstream_error" | "network" | "bad_response";

export class AiUnavailableError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message?: string,
  ) {
    super(message ?? `AI unavailable: ${code}`);
    this.name = "AiUnavailableError";
  }
}

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/** Swaps a retired Groq model for its replacement. */
export function resolveGroqModel(requested: string | null | undefined): string {
  const model = requested?.trim() || DEFAULT_GROQ_MODEL;
  const replacement = RETIRED_GROQ_MODELS[model];
  if (replacement) {
    console.warn(`[ai] GROQ_MODEL "${model}" has been retired by Groq; using "${replacement}". Update GROQ_MODEL to stop this warning.`);
    return replacement;
  }
  return model;
}

/** gpt-oss models think before answering; those tokens need room, and the thinking isn't needed back. */
export function isReasoningModel(model: string): boolean {
  return model.startsWith("openai/gpt-oss");
}

/** Extra token room for a reasoning model's thinking, on top of the reply itself. */
const REASONING_HEADROOM = 1024;

export function buildGroqBody(model: string, messages: LlmMessage[], options: CompletionOptions) {
  const maxTokens = options.maxTokens ?? LIMITS.maxOutputTokens;
  const reasoning = isReasoningModel(model);
  return {
    model,
    messages,
    temperature: options.temperature ?? 0.3,
    ...(reasoning
      ? { max_completion_tokens: maxTokens + REASONING_HEADROOM, reasoning_effort: "low", include_reasoning: false }
      : { max_tokens: maxTokens }),
    ...(options.json ? { response_format: { type: "json_object" } } : {}),
  };
}

/** Minimal Groq client over the OpenAI-compatible REST API (no SDK needed). */
export class GroqClient implements LlmClient {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number = LIMITS.aiTimeoutMs,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async complete(messages: LlmMessage[], options: CompletionOptions = {}): Promise<string> {
    let res: Response;
    try {
      res = await this.fetchImpl(GROQ_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(buildGroqBody(this.model, messages, options)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      throw new AiUnavailableError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
    }

    // Groq rejects JSON mode when the model's output isn't valid JSON: retry once in plain mode.
    if (res.status === 400 && options.json) {
      return this.complete(messages, { ...options, json: false });
    }
    if (res.status === 401 || res.status === 403) throw new AiUnavailableError("missing_key", "Groq rejected the API key");
    if (res.status === 429) throw new AiUnavailableError("rate_limited");
    if (!res.ok) throw new AiUnavailableError("upstream_error", `Groq responded with ${res.status}`);

    const data = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    } | null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) throw new AiUnavailableError("bad_response");
    return content;
  }
}

/** Returns null when GROQ_API_KEY is missing so callers can fall back honestly. */
export function createLlmFromEnv(): LlmClient | null {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;
  return new GroqClient(key, resolveGroqModel(process.env.GROQ_MODEL));
}
