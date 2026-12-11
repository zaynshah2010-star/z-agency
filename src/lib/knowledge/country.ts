/** Where a shop is: decides the currency its prices are shown in and the local time the assistant uses. */
export const COUNTRIES = {
  GB: { name: "United Kingdom", currency: "GBP", timeZone: "Europe/London" },
  SA: { name: "Saudi Arabia", currency: "SAR", timeZone: "Asia/Riyadh" },
} as const;

export type CountryCode = keyof typeof COUNTRIES;
export const COUNTRY_CODES = Object.keys(COUNTRIES) as CountryCode[];

export function isCountry(v: unknown): v is CountryCode {
  return typeof v === "string" && v in COUNTRIES;
}

/** "£25", "£12.50", "SAR 50", "SAR 47.50". */
export function formatMoney(value: number, country: CountryCode = "GB"): string {
  const n = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return country === "SA" ? `SAR ${n}` : `£${n}`;
}

export function currencyLabel(country: CountryCode = "GB"): string {
  return country === "SA" ? "SAR" : "£";
}
