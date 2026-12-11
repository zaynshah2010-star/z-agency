import { formatMoney, type CountryCode } from "./country";
import { DAY_KEYS, DAY_LABELS, type DayHours, type OpeningHours, type ServiceInfo } from "./types";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value: string): boolean {
  return TIME_RE.test(value);
}

export function formatGBP(value: number): string {
  return Number.isInteger(value) ? `£${value}` : `£${value.toFixed(2)}`;
}

export function formatServicePrice(service: Pick<ServiceInfo, "price" | "priceFrom">, country: CountryCode = "GB"): string | null {
  if (service.price === null || service.price === undefined) return null;
  return `${service.priceFrom ? "from " : ""}${formatMoney(Number(service.price), country)}`;
}

export function formatDuration(minutes: number | null): string | null {
  if (!minutes) return null;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Turn whatever is stored in the jsonb column into clean, validated hours. */
export function normalizeOpeningHours(raw: unknown): OpeningHours {
  const out: OpeningHours = {};
  if (!raw || typeof raw !== "object") return out;
  const source = raw as Record<string, unknown>;
  for (const day of DAY_KEYS) {
    const value = source[day];
    if (!value || typeof value !== "object") continue;
    const v = value as Partial<DayHours>;
    if (v.closed === true) {
      out[day] = { closed: true, open: "", close: "" };
    } else if (typeof v.open === "string" && typeof v.close === "string" && isValidTime(v.open) && isValidTime(v.close)) {
      out[day] = { closed: false, open: v.open, close: v.close };
    }
  }
  return out;
}

export function hasAnyHours(hours: OpeningHours): boolean {
  return DAY_KEYS.some((d) => hours[d] !== undefined);
}

export function formatHoursLines(hours: OpeningHours): string[] {
  return DAY_KEYS.map((day) => {
    const h = hours[day];
    if (!h) return `${DAY_LABELS[day]}: not provided`;
    if (h.closed) return `${DAY_LABELS[day]}: closed`;
    return `${DAY_LABELS[day]}: ${h.open}–${h.close}`;
  });
}
