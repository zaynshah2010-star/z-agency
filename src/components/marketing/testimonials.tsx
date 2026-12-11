import { BRAND } from "@/lib/brand";
import { TESTIMONIALS } from "@/lib/testimonials";
import { englishT, type Translate } from "@/lib/i18n/translate";

/** Renders nothing until there are real testimonials in src/lib/testimonials.ts. */
export function Testimonials({ t = englishT }: { t?: Translate }) {
  if (TESTIMONIALS.length === 0) return null;
  return (
    <section aria-labelledby="testimonials-title" className="border-t border-line py-20">
      <h2 id="testimonials-title" className="type-display text-[26px] text-chalk sm:text-[30px]">
        {t("From barbershops using {brand}", { brand: BRAND.name })}
      </h2>
      <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map((t) => (
          <figure key={`${t.name}-${t.shop}`} className="flex flex-col justify-between rounded-2xl border border-line bg-charcoal p-6">
            <blockquote className="text-[16px] leading-relaxed text-chalk">“{t.quote}”</blockquote>
            <figcaption className="mt-6 text-[13.5px] text-mute">
              <span className="text-soft">{t.name}</span>, {t.shop}, {t.town}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
