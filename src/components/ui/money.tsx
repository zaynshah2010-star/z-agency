import type { CountryCode } from "@/lib/knowledge/country";

/** The amount as written after the symbol: "50" or "47.50". */
function figure(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/**
 * A price on screen. Saudi shops show the official Saudi riyal sign (loaded as a small web font,
 * see globals.css), with "SAR" for screen readers; UK shops show £. Text that leaves the screen
 * (the assistant's replies, WhatsApp reports) keeps "SAR", which every phone can display.
 */
export function Money({ value, country = "GB" }: { value: number; country?: CountryCode }) {
  if (country !== "SA") return <span className="whitespace-nowrap">£{figure(value)}</span>;
  return (
    <span className="whitespace-nowrap" dir="ltr">
      <span className="riyal" aria-hidden="true">
        {""}
      </span>
      <span className="sr-only">SAR </span>
      {figure(value)}
    </span>
  );
}

export function ServicePrice({ price, priceFrom, country, fromLabel = "from" }: { price: number | null; priceFrom: boolean; country?: CountryCode; fromLabel?: string }) {
  if (price === null) return null;
  return (
    <>
      {priceFrom ? `${fromLabel} ` : ""}
      <Money value={price} country={country} />
    </>
  );
}
