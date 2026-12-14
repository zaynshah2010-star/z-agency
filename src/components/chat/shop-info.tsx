import { CalendarCheck, MapPin, Phone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { formatDuration, hasAnyHours } from "@/lib/knowledge/format";
import { ServicePrice } from "@/components/ui/money";
import { DAY_KEYS, DAY_LABELS, type BusinessKnowledge, type DayKey } from "@/lib/knowledge/types";

function todayKey(): DayKey {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short" }).format(new Date()).toLowerCase();
  return (DAY_KEYS.find((d) => day.startsWith(d)) ?? "mon") as DayKey;
}

/** The shop's details: shown beside the full-page chat, in the phone info sheet, or alone when chat is off. */
export function ShopInfo({ k }: { k: BusinessKnowledge }) {
  const today = todayKey();
  const mapsUrl = k.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${k.name}, ${k.address}`)}` : null;

  return (
    <div className="flex min-h-full flex-col gap-10 px-6 py-8 xl:px-8">
      <div>
        <h1 className="type-display text-[30px] text-chalk xl:text-[34px]">{k.name}</h1>
        {k.address ? <p className="mt-2 text-[15px] leading-relaxed text-soft">{k.address}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          {k.bookingUrl ? (
            <a href={k.bookingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary")}>
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Book an appointment
            </a>
          ) : null}
          {k.phone ? (
            <a href={`tel:${k.phone.replace(/\s+/g, "")}`} className={buttonClass("secondary")}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              {k.phone}
            </a>
          ) : null}
        </div>
      </div>

      {hasAnyHours(k.openingHours) ? (
        <section aria-labelledby="shop-hours">
          <h2 id="shop-hours" className="text-[13px] font-semibold text-chalk">
            Opening times
          </h2>
          <dl className="mt-3 space-y-2 text-[14px]">
            {DAY_KEYS.map((d) => {
              const h = k.openingHours[d];
              const isToday = d === today;
              return (
                <div key={d} className="flex justify-between gap-6">
                  <dt className={isToday ? "font-medium text-chalk" : "text-soft"}>
                    {DAY_LABELS[d]}
                    {isToday ? <span className="ml-2 text-xs font-normal text-brass">Today</span> : null}
                  </dt>
                  <dd className={`tnum ${isToday ? "text-chalk" : "text-mute"}`}>{!h ? "Not listed" : h.closed ? "Closed" : `${h.open}–${h.close}`}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      ) : null}

      {k.services.length > 0 ? (
        <section aria-labelledby="shop-prices">
          <h2 id="shop-prices" className="text-[13px] font-semibold text-chalk">
            Prices
          </h2>
          <ul className="mt-2">
            {k.services.map((s) => {
              const price = s.price === null || s.price === undefined ? null : <ServicePrice price={Number(s.price)} priceFrom={Boolean(s.priceFrom)} country={k.country} />;
              const meta = [formatDuration(s.durationMinutes), s.description].filter(Boolean).join(". ");
              return (
                <li key={s.name} className="border-b border-line py-3 last:border-b-0">
                  <div className="flex items-baseline gap-3">
                    <span className="text-[14.5px] font-medium text-chalk">{s.name}</span>
                    <span aria-hidden="true" className="min-w-4 flex-1 -translate-y-1 border-b border-dotted border-line-strong" />
                    <span className="type-display tnum text-[16px] text-brass">{price ?? "Ask in shop"}</span>
                  </div>
                  {meta ? <p className="mt-0.5 text-[13px] text-mute">{meta}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {mapsUrl ? (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 text-[14px] text-brass hover:underline">
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Open in Google Maps
        </a>
      ) : null}

      <p className="mt-auto pt-6 text-xs text-mute">Chat assistant by {BRAND.name}</p>
    </div>
  );
}
