import { Check } from "lucide-react";
import { COMPARISON, formatPrice, PLANS, type ComparisonValue } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { englishT, type Translate } from "@/lib/i18n/translate";

function Cell({ value, t }: { value: ComparisonValue; t: Translate }) {
  if (value === true) {
    return (
      <>
        <Check className="mx-auto h-4.5 w-4.5 text-brass" aria-hidden="true" />
        <span className="sr-only">{t("Included")}</span>
      </>
    );
  }
  if (value === false) {
    return (
      <>
        <span className="text-line-strong" aria-hidden="true">
          –
        </span>
        <span className="sr-only">{t("Not included")}</span>
      </>
    );
  }
  if (value === "coming_soon") {
    return <span className="inline-block whitespace-nowrap rounded-full border border-line-strong px-2 py-px text-[11.5px] text-mute">{t("Coming soon")}</span>;
  }
  return <span className="text-[13.5px] text-soft">{t(value)}</span>;
}

/** Feature-by-package comparison. Scrolls sideways on phones with the feature column pinned. */
export function ComparisonTable({ t = englishT }: { t?: Translate }) {
  const highlight = (recommended?: boolean) => (recommended ? "bg-brass/[0.04]" : "");

  return (
    <section aria-labelledby="compare-title" className="border-t border-line py-20">
      <h2 id="compare-title" className="type-display text-[26px] text-chalk sm:text-[30px]">
        {t("Compare packages")}
      </h2>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-charcoal" role="region" aria-labelledby="compare-title" tabIndex={0}>
        <table className="w-full min-w-[640px] border-collapse text-start text-[14px]">
          <caption className="sr-only">{t("Features included in each Zagency package")}</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="sticky start-0 z-10 w-[42%] bg-charcoal px-5 py-4 text-start align-bottom text-[13px] font-medium text-mute">
                {t("Feature")}
              </th>
              {PLANS.map((p) => (
                <th key={p.id} scope="col" className={cn("px-4 py-4 text-center align-bottom", highlight(p.recommended))}>
                  {p.recommended ? <span className="mb-1.5 block text-[11.5px] font-medium text-brass">{t("Recommended")}</span> : null}
                  <span className="block text-[15px] font-semibold text-chalk">{p.name}</span>
                  <span className="tnum mt-0.5 block text-[13px] font-normal text-mute">{t("{price} / month", { price: formatPrice(p.monthlyPrice) })}</span>
                </th>
              ))}
            </tr>
          </thead>

          {COMPARISON.map((group) => (
            <tbody key={group.title}>
              <tr>
                <th scope="colgroup" className="sticky start-0 z-10 bg-charcoal px-5 pb-2 pt-6 text-start text-[13px] font-semibold text-chalk">
                  {t(group.title)}
                </th>
                {PLANS.map((p) => (
                  <td key={p.id} className={highlight(p.recommended)} />
                ))}
              </tr>
              {group.rows.map((row) => (
                <tr key={row.label} className="border-t border-line/60">
                  <th scope="row" className="sticky start-0 z-10 bg-charcoal px-5 py-3.5 text-start font-normal text-soft">
                    {t(row.label)}
                  </th>
                  {PLANS.map((p) => (
                    <td key={p.id} className={cn("px-4 py-3.5 text-center", highlight(p.recommended))}>
                      <Cell value={row.values[p.id]} t={t} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}

          <tbody>
            <tr className="border-t border-line">
              <th scope="row" className="sticky start-0 z-10 bg-charcoal px-5 py-4 text-start font-medium text-chalk">
                {t("One-time setup")}
              </th>
              {PLANS.map((p) => (
                <td key={p.id} className={cn("tnum px-4 py-4 text-center text-soft", highlight(p.recommended))}>
                  {p.setupFee ? formatPrice(p.setupFee) : t("None")}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mute md:hidden">{t("Swipe the table sideways to see every package.")}</p>
    </section>
  );
}
