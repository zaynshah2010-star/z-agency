const TZ = "Europe/London";

export function formatUkNow(date: Date, timeZone: string = TZ): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatDateTime(iso: string, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function formatRelative(
  iso: string,
  now: Date = new Date(),
  t: (s: string, v?: Record<string, string | number>) => string = (s, v) => (v ? s.replace(/\{n\}/g, String(v.n)) : s),
  locale = "en-GB",
): string {
  const diff = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (diff < 45) return t("just now");
  const mins = Math.round(diff / 60);
  if (mins < 60) return t("{n} min ago", { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return t("{n} h ago", { n: hours });
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? t("yesterday") : t("{n} days ago", { n: days });
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(iso));
}

/** Midnight in the UK today, as a UTC Date (handles GMT/BST). */
export function startOfTodayInLondon(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const midnightUtc = Date.UTC(get("year"), get("month") - 1, get("day"));
  const offsetLabel =
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, timeZoneName: "shortOffset" })
      .formatToParts(new Date(midnightUtc))
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const match = offsetLabel.match(/GMT([+-]\d+)?/);
  const offsetHours = match?.[1] ? Number(match[1]) : 0;
  return new Date(midnightUtc - offsetHours * 3_600_000);
}

/** The 1st of this month at midnight UK time, as a UTC Date (handles GMT/BST). */
export function startOfMonthInLondon(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  // Noon UTC on the 1st is always the 1st in London; startOfTodayInLondon then finds its midnight.
  return startOfTodayInLondon(new Date(Date.UTC(get("year"), get("month") - 1, 1, 12)));
}

/** A calendar date in UK time, for example "4 Dec 2026". */
export function formatDate(iso: string, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

/** The last second of a calendar day (YYYY-MM-DD) in UK time, or null if it isn't a valid date. */
export function endOfDayInLondon(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const noonUtc = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(noonUtc.getTime()) || noonUtc.toISOString().slice(0, 10) !== ymd) return null;
  const londonHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(noonUtc));
  return new Date(Date.parse(`${ymd}T23:59:59Z`) - (londonHour - 12) * 3_600_000);
}
