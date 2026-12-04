import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { PRICING_FAQ } from "@/lib/pricing";

/** Owner questions. Built on <details>, so it opens and closes without JavaScript and works with a keyboard. */
export function PricingFaq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="grid scroll-mt-6 gap-10 border-t border-line py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
      <div>
        <h2 id="faq-title" className="type-display text-[26px] text-chalk sm:text-[30px]">
          Questions barbershop owners ask
        </h2>
        <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-mute">
          Something else on your mind?{" "}
          <Link href="/demo" className="text-brass underline-offset-4 hover:underline">
            Book a free demo
          </Link>{" "}
          and ask us directly.
        </p>
      </div>

      <div className="divide-y divide-line border-y border-line">
        {PRICING_FAQ.map((item) => (
          <details key={item.question} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-md py-5 text-[16px] font-medium text-chalk transition-colors hover:text-brass-hi [&::-webkit-details-marker]:hidden">
              {item.question}
              <ChevronDown className="h-5 w-5 shrink-0 text-mute transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="max-w-[62ch] pb-6 pr-8 text-[15px] leading-relaxed text-soft">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
