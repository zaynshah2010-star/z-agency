import { Wordmark } from "@/components/brand";
import { ComparisonTable } from "@/components/marketing/comparison-table";
import { PricingFaq } from "@/components/marketing/pricing-faq";
import { PricingSection } from "@/components/marketing/pricing-section";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

const example = [
  { from: "customer", text: "How much is a skin fade?" },
  { from: "assistant", text: "A skin fade is £25 and takes about 45 minutes. You can book here: booking.example.com/fade-and-co" },
  { from: "customer", text: "Can you fit me and my 4 mates in on Saturday for a stag do?" },
  {
    from: "assistant",
    text: "I can't see the diary, so I won't promise a time. I've logged this for the team so someone can sort a group booking with you. What's your name and best number?",
  },
] as const;

const channels = [
  { name: "Website chat", status: "Available now", body: "Add one line of code to your site, or share your chat page link in your Instagram bio." },
  { name: "WhatsApp", status: "Planned", body: "The same knowledge and rules, answering on your business WhatsApp number." },
  { name: "Phone", status: "Planned", body: "Answers calls when you're mid-cut and transfers to you when it should." },
];

const rules = [
  "Quotes only the prices and hours you've entered",
  "Never says a slot is free or that a booking is made",
  "Sends complaints, refunds and anything unusual straight to you",
  "Says \"I don't know\" instead of guessing",
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <nav className="flex items-center justify-between py-6">
        <Wordmark />
        <div className="flex items-center gap-1 sm:gap-2">
          <a href="#pricing" className={buttonClass("ghost", "sm")}>
            Pricing
          </a>
          <ButtonLink href="/sign-in" variant="ghost" size="sm">
            Sign in
          </ButtonLink>
          <ButtonLink href="/sign-up" size="sm">
            Create account
          </ButtonLink>
        </div>
      </nav>

      <section className="grid items-center gap-14 pb-24 pt-16 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <h1 className="type-display max-w-[15ch] text-[44px] text-chalk sm:text-[64px]">The front desk that answers while you cut.</h1>
          <p className="mt-6 max-w-[52ch] text-[17px] leading-relaxed text-soft">
            {BRAND.name} replies to your customers' questions about prices, opening times and where you are, sends them to your
            booking page, and passes anything tricky back to you.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/sign-up" size="lg">
              Set up your receptionist
            </ButtonLink>
            <ButtonLink href="/sign-in" variant="secondary" size="lg">
              Sign in
            </ButtonLink>
          </div>
        </div>

        <figure className="rounded-2xl border border-line bg-charcoal p-5 sm:p-6">
          <figcaption className="mb-5 flex items-center justify-between text-[13px] text-mute">
            <span>Example conversation</span>
            <span className="rounded-full border border-line-strong px-2.5 py-0.5 text-xs">Illustration</span>
          </figcaption>
          <div className="space-y-3">
            {example.map((m, i) =>
              m.from === "customer" ? (
                <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brass px-3.5 py-2.5 text-[14px] leading-relaxed text-ink">
                  {m.text}
                </p>
              ) : (
                <p key={i} className="max-w-[88%] rounded-2xl rounded-bl-md bg-graphite px-3.5 py-2.5 text-[14px] leading-relaxed text-chalk">
                  {m.text}
                </p>
              ),
            )}
          </div>
        </figure>
      </section>

      <section className="grid gap-12 border-t border-line py-20 lg:grid-cols-[1fr_1.4fr]">
        <h2 className="type-display max-w-[14ch] text-[30px] text-chalk">It won't make things up.</h2>
        <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {rules.map((r) => (
            <li key={r} className="border-l-2 border-brass pl-4 text-[15.5px] leading-relaxed text-soft">
              {r}
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-line py-20">
        <h2 className="type-display text-[30px] text-chalk">One receptionist, every channel</h2>
        <div className="mt-10 divide-y divide-line border-y border-line">
          {channels.map((c) => (
            <div key={c.name} className="grid gap-2 py-6 sm:grid-cols-[220px_140px_1fr] sm:items-baseline">
              <p className="text-[17px] font-medium text-chalk">{c.name}</p>
              <p className={c.status === "Available now" ? "text-sm text-brass" : "text-sm text-mute"}>{c.status}</p>
              <p className="text-[15px] leading-relaxed text-soft">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      <PricingSection />
      <ComparisonTable />
      <PricingFaq />

      <footer className="flex flex-col gap-2 border-t border-line py-10 text-sm text-mute sm:flex-row sm:justify-between">
        <span>{BRAND.name}. Built for independent UK barbershops.</span>
        <span>Your data stays in your own Supabase project.</span>
      </footer>
    </div>
  );
}
