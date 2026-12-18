import { isValidTime } from "../knowledge/format";
import { isServiceIcon, type ServiceIconKind } from "../takings/service-icons";
import { parseServiceNames, type ServiceNames } from "../i18n/service-names";
import { isCountry, type CountryCode } from "../knowledge/country";
import { DAY_KEYS, DAY_LABELS, TONES, type OpeningHours, type Tone } from "../knowledge/types";
import { isAllowedWebhookUrl } from "../handover/notify";
import { SLUG_RE } from "../utils";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function text(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function optional(fd: FormData, key: string, max: number, label: string): Parsed<string | null> {
  const v = text(fd, key);
  if (!v) return { ok: true, value: null };
  if (v.length > max) return { ok: false, error: `${label} must be ${max} characters or fewer.` };
  return { ok: true, value: v };
}

function required(fd: FormData, key: string, max: number, label: string): Parsed<string> {
  const v = text(fd, key);
  if (!v) return { ok: false, error: `${label} is required.` };
  if (v.length > max) return { ok: false, error: `${label} must be ${max} characters or fewer.` };
  return { ok: true, value: v };
}

function httpsUrl(fd: FormData, key: string, label: string): Parsed<string | null> {
  const v = text(fd, key);
  if (!v) return { ok: true, value: null };
  try {
    const url = new URL(v);
    if (url.protocol !== "https:") return { ok: false, error: `${label} must start with https://` };
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: `${label} doesn't look like a valid link.` };
  }
}

function email(fd: FormData, key: string, label: string): Parsed<string | null> {
  const v = text(fd, key);
  if (!v) return { ok: true, value: null };
  if (v.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { ok: false, error: `${label} isn't a valid email address.` };
  return { ok: true, value: v };
}

function collect<T extends Record<string, Parsed<unknown>>>(
  fields: T,
): Parsed<{ [K in keyof T]: T[K] extends Parsed<infer V> ? V : never }> {
  const out: Record<string, unknown> = {};
  for (const [key, result] of Object.entries(fields)) {
    if (!result.ok) return { ok: false, error: result.error };
    out[key] = result.value;
  }
  return { ok: true, value: out as { [K in keyof T]: T[K] extends Parsed<infer V> ? V : never } };
}

export function parseSlug(fd: FormData): Parsed<string> {
  const v = text(fd, "slug").toLowerCase();
  if (!SLUG_RE.test(v)) {
    return { ok: false, error: "Chat link must be 3–48 characters: lowercase letters, numbers and hyphens." };
  }
  return { ok: true, value: v };
}

export function parseOpeningHours(fd: FormData): Parsed<OpeningHours> {
  const hours: OpeningHours = {};
  for (const day of DAY_KEYS) {
    if (fd.get(`hours_${day}_closed`) === "on") {
      hours[day] = { closed: true, open: "", close: "" };
      continue;
    }
    const open = text(fd, `hours_${day}_open`);
    const close = text(fd, `hours_${day}_close`);
    if (!open && !close) continue; // not provided
    if (!isValidTime(open) || !isValidTime(close)) {
      return { ok: false, error: `Add both an opening and closing time for ${DAY_LABELS[day]}, or mark it closed.` };
    }
    if (open >= close) return { ok: false, error: `${DAY_LABELS[day]}: closing time must be after opening time.` };
    hours[day] = { closed: false, open, close };
  }
  return { ok: true, value: hours };
}

function country(fd: FormData): Parsed<CountryCode> {
  const v = text(fd, "country") || "GB";
  return isCountry(v) ? { ok: true, value: v } : { ok: false, error: "Choose where your shop is." };
}

export function parseBusinessForm(fd: FormData) {
  const hours = parseOpeningHours(fd);
  if (!hours.ok) return hours;
  const fields = collect({
    business_name: required(fd, "business_name", 120, "Business name"),
    slug: parseSlug(fd),
    address: optional(fd, "address", 300, "Address"),
    phone: optional(fd, "phone", 40, "Phone number"),
    email: email(fd, "email", "Email"),
    booking_url: httpsUrl(fd, "booking_url", "Booking link"),
    review_url: httpsUrl(fd, "review_url", "Google review link"),
    country: country(fd),
    policies: optional(fd, "policies", 4000, "Policies"),
    human_contact_name: optional(fd, "human_contact_name", 80, "Contact name"),
    human_contact_phone: optional(fd, "human_contact_phone", 40, "Contact phone"),
    human_contact_email: email(fd, "human_contact_email", "Contact email"),
  });
  if (!fields.ok) return fields;
  return { ok: true as const, value: { ...fields.value, opening_hours: hours.value } };
}

export function parseNewBusinessForm(fd: FormData) {
  return collect({
    business_name: required(fd, "business_name", 120, "Business name"),
    slug: parseSlug(fd),
    phone: optional(fd, "phone", 40, "Phone number"),
    booking_url: httpsUrl(fd, "booking_url", "Booking link"),
    country: country(fd),
  });
}

export function parseServiceForm(fd: FormData) {
  const priceRaw = text(fd, "price").replace(/^(?:£|SAR)\s*/i, "");
  let price: number | null = null;
  if (priceRaw) {
    price = Number(priceRaw);
    if (!Number.isFinite(price) || price < 0 || price > 99999) return { ok: false as const, error: "Enter a price like 25 or 12.50." };
    price = Math.round(price * 100) / 100;
  }
  const durationRaw = text(fd, "duration_minutes");
  let duration: number | null = null;
  if (durationRaw) {
    duration = Number(durationRaw);
    if (!Number.isInteger(duration) || duration < 5 || duration > 600) {
      return { ok: false as const, error: "Duration must be a whole number of minutes between 5 and 600." };
    }
  }
  const fields = collect({
    service_name: required(fd, "service_name", 120, "Service name"),
    description: optional(fd, "description", 500, "Description"),
  });
  if (!fields.ok) return fields;
  return {
    ok: true as const,
    value: {
      ...fields.value,
      price,
      price_from: fd.get("price_from") === "on",
      duration_minutes: duration,
      // "auto" (or anything unknown) means: pick a picture from the name.
      icon: isServiceIcon(fd.get("icon")) ? (fd.get("icon") as ServiceIconKind) : null,
    },
  };
}

/** Names the owner typed for the till in other languages. Blank ones are filled in automatically. */
export function parseServiceNameFields(fd: FormData): ServiceNames {
  return parseServiceNames({ en: fd.get("name_en"), ar: fd.get("name_ar"), ur: fd.get("name_ur"), hi: fd.get("name_hi") });
}

export function parseFaqForm(fd: FormData) {
  return collect({
    question: required(fd, "question", 300, "Question"),
    answer: required(fd, "answer", 1500, "Answer"),
  });
}

function commission(fd: FormData): Parsed<number | null> {
  const v = text(fd, "commission_percent").replace(/%$/, "").trim();
  if (!v) return { ok: true, value: null };
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 && Math.round(n * 100) === n * 100
    ? { ok: true, value: n }
    : { ok: false, error: "Commission is a percentage from 0 to 100." };
}

export function parseStaffForm(fd: FormData) {
  return collect({
    name: required(fd, "name", 80, "Name"),
    role: optional(fd, "role", 120, "Role"),
    commission_percent: commission(fd),
  });
}

export function parseAiSettingsForm(fd: FormData) {
  const toneRaw = text(fd, "tone");
  if (!TONES.includes(toneRaw as Tone)) return { ok: false as const, error: "Choose a tone." };
  const webhook = httpsUrl(fd, "handover_webhook_url", "Alert webhook");
  if (!webhook.ok) return webhook;
  if (webhook.value && !isAllowedWebhookUrl(webhook.value)) {
    return { ok: false as const, error: "Alert webhook must be a Slack, Discord, Zapier or Make webhook URL." };
  }
  const fields = collect({
    welcome_message: required(fd, "welcome_message", 500, "Welcome message"),
    custom_instructions: optional(fd, "custom_instructions", 2000, "Instructions"),
  });
  if (!fields.ok) return fields;
  return {
    ok: true as const,
    value: {
      ...fields.value,
      tone: toneRaw as Tone,
      assistant_enabled: fd.get("assistant_enabled") === "on",
      handover_webhook_url: webhook.value,
    },
  };
}
