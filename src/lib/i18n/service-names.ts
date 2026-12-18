import type { LlmClient } from "../ai/llm";
import { LANGS, type Lang } from "./languages";

/** A service's name in each language the till speaks. */
export type ServiceNames = Partial<Record<Lang, string>>;

const clean = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f\u007f<>]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120)
    : "";

/** Keeps only the four languages, as short plain text. */
export function parseServiceNames(raw: unknown): ServiceNames {
  const out: ServiceNames = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const l of LANGS) {
    const v = clean((raw as Record<string, unknown>)[l]);
    if (v) out[l] = v;
  }
  return out;
}

const PROMPT = `You translate the names of barbershop services for the price buttons on a shop tablet.
Return JSON only, in this shape: {"en": "...", "ar": "...", "ur": "...", "hi": "..."}.
Use the short, everyday words a barber would use (1 to 4 words): Arabic in Arabic script, Urdu in Urdu script, Hindi in Devanagari.
If the name is already in one of these languages, keep it exactly as written for that language.
Translate the name only. Never add prices, numbers, emojis or explanations.`;

/** Fills in the other languages for a service name. Null if the AI isn't available. */
export async function translateServiceName(llm: LlmClient | null, name: string): Promise<ServiceNames | null> {
  if (!llm || !name.trim()) return null;
  try {
    const raw = await llm.complete(
      [
        { role: "system", content: PROMPT },
        { role: "user", content: JSON.stringify({ name: name.slice(0, 120) }) },
      ],
      { json: true, maxTokens: 200, temperature: 0 },
    );
    const names = parseServiceNames(JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")));
    return Object.keys(names).length > 0 ? names : null;
  } catch {
    return null;
  }
}

/** The name to show in a language, or what the owner typed if there's no translation. */
export function serviceNameIn(names: ServiceNames | null | undefined, fallback: string, lang: Lang): string {
  return names?.[lang] || fallback;
}

export function hasAllNames(names: ServiceNames | null | undefined): boolean {
  return LANGS.every((l) => !!names?.[l]);
}
