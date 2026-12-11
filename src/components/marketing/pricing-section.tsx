import { Check, Clock } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { formatPrice, isExternal, PLANS, PRICING_NOTE, SETUP_FEE_EXPLAINER, type Plan } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { englishT, type Translate } from "@/lib/i18n/translate";

/** Pricing cards. All content comes from src/lib/pricing.ts. */
export function PricingSection({ t = englishT }: { t?: Translate }) {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-6 border-t border-line py-20">
      <div className="max-w-2xl">
        <h2 id="pricing-title" className="type-display text-[30px] text-chalk sm:text-[36px]">
          {t("Pricing")}
        </h2>
        <p className="mt-3 text-[16px] leading-relaxed text-soft">
          {t(
            "A monthly subscription in pounds, plus a one-time setup fee where we get the receptionist ready for your shop. Starter is available now. Growth and Complete open when the WhatsApp and phone receptionists launch. Cancel any time.",
          )}
        </p>
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <PlanCard key={plan.id} plan={plan} t={t} />
        ))}
      </div>

      <div className="mt-8 grid gap-4 text-[13.5px] leading-relaxed text-mute md:grid-cols-2 md:gap-10">
        <p>{t(SETUP_FEE_EXPLAINER)}</p>
        <p>{t(PRICING_NOTE)}</p>
      </div>
    </section>
  );
}

/** Also used on the dashboard's Package page, where `current` marks the shop's own package. */
export function PlanCard({ plan, current = false, t = englishT }: { plan: Plan; current?: boolean; t?: Translate }) {
  const waitlist = plan.availability === "waitlist";
  const isDemo = plan.cta.href.startsWith("/demo");
  // A package that can't be bought yet never shows a "Get started" button.
  const label = waitlist && !isDemo ? t("Join the waitlist") : t(plan.cta.label);
  const className = buttonClass(plan.recommended ? "primary" : "secondary", "lg", "mt-6 w-full");

  return (
    <article
      aria-labelledby={`plan-${plan.id}`}
      className={cn(
        "flex flex-col rounded-2xl border bg-charcoal p-6 transition-colors duration-200 sm:p-7",
        plan.recommended
          ? "border-brass/50 shadow-[0_0_0_1px_rgba(201,163,94,0.12)] hover:border-brass/70"
          : "border-line hover:border-line-strong",
      )}
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h3 id={`plan-${plan.id}`} className="text-[17px] font-semibold text-chalk">
          {plan.name}
        </h3>
        {plan.recommended ? (
          <span className="rounded-full border border-brass/40 bg-brass/10 px-2.5 py-0.5 text-xs font-medium text-brass">{t("Recommended")}</span>
        ) : null}
      </div>
      <p className="mt-2 text-[14px] leading-relaxed text-mute lg:min-h-[44px]">{t(plan.description)}</p>

      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="type-display tnum text-[44px] text-chalk">{formatPrice(plan.monthlyPrice)}</span>
        <span className="text-[15px] text-mute">{t("/ month")}</span>
      </div>
      <p className="mt-1 text-[13.5px] text-soft">
        {plan.setupFee ? t("+ {price} one-time setup", { price: formatPrice(plan.setupFee) }) : t("No setup fee")}
      </p>

      {current ? (
        <p className="mt-6 flex h-12 items-center justify-center gap-2 rounded-[10px] border border-sage/40 bg-sage/10 text-[15px] font-medium text-sage">
          <Check className="h-4 w-4" aria-hidden="true" />
          {t("Your package")}
        </p>
      ) : isExternal(plan.cta.href) ? (
        <a href={plan.cta.href} target="_blank" rel="noopener noreferrer" className={className}>
          {label}
        </a>
      ) : (
        <Link href={plan.cta.href} className={className}>
          {label}
        </Link>
      )}
      {!current && waitlist && plan.waitlistNote ? <p className="mt-2.5 text-center text-xs text-mute">{t(plan.waitlistNote)}</p> : null}

      <div className="my-6 h-px bg-line" aria-hidden="true" />

      <ul className="space-y-3 text-[14px] leading-snug">
        {plan.includesPrevious ? <li className="font-medium text-chalk">{t("{previous}, plus:", { previous: t(plan.includesPrevious) })}</li> : null}
        {plan.features.map((f) => (
          <li key={f.label} className="flex gap-3">
            {f.status === "available" ? (
              <Check className="mt-px h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
            ) : (
              <Clock className="mt-px h-4 w-4 shrink-0 text-mute" aria-hidden="true" />
            )}
            <span className={f.status === "available" ? "text-soft" : "text-mute"}>
              {t(f.label)}
              {f.status === "coming_soon" ? (
                <span className="ms-2 inline-block whitespace-nowrap rounded-full border border-line-strong px-2 py-px align-[1px] text-[11px] text-mute">
                  {t("Coming soon")}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
