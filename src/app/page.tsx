import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { ComparisonTable } from "@/components/marketing/comparison-table";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";
import { LiveDemo, TryDemoButton } from "@/components/marketing/live-demo";
import { PricingFaq } from "@/components/marketing/pricing-faq";
import { PricingSection } from "@/components/marketing/pricing-section";
import { Testimonials } from "@/components/marketing/testimonials";
import { WaitlistButton } from "@/components/marketing/waitlist-button";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const steps = [
  {
    title: "We set it up for your shop",
    body: "We add your services, prices, opening times, policies and booking link, then test it with you before it goes live.",
  },
  {
    title: "Customers ask, it answers",
    body: "Share your chat page in your Instagram bio and Google profile, or add one line of code to your website. It replies straight away, day and night.",
  },
  {
    title: "You stay in charge",
    body: "Every conversation shows up in your dashboard. It never books or promises a slot, and anything it can't handle comes back to you.",
  },
];

const rules = [
  "Quotes only the prices and hours you've entered",
  "Never says a slot is free or that a booking is made",
  "Leaves complaints, refunds and anything unusual to you",
  "Says \"I don't know\" instead of guessing",
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brass focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>

      <header className="flex items-center justify-between py-6">
        <Link href="/" className="rounded-md" aria-label={`${BRAND.name} home`}>
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <a href="#pricing" className={buttonClass("ghost", "sm")}>
            Pricing
          </a>
          <a href="#faq" className={buttonClass("ghost", "sm")}>
            FAQ
          </a>
          <ButtonLink href="/sign-in" variant="ghost" size="sm">
            Sign in
          </ButtonLink>
        </nav>
      </header>

      <main id="main">
        <section aria-labelledby="hero-title" className="grid items-center gap-12 pb-20 pt-10 lg:grid-cols-[1fr_1.02fr] lg:gap-14 lg:pt-16">
          <div>
            <h1 id="hero-title" className="type-display max-w-[15ch] text-[44px] text-chalk sm:text-[64px]">
              The front desk that answers while you cut.
            </h1>
            <p className="mt-6 max-w-[54ch] text-[17px] leading-relaxed text-soft">
              {BRAND.name} is an AI receptionist for independent UK barbershops. While your hands are full, it answers customers on your website
              about prices, services, opening times and where you are, then sends them to your booking page. Fewer interruptions mid-cut, and
              no enquiry left waiting.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <TryDemoButton className={buttonClass("primary", "lg")}>Try the live demo</TryDemoButton>
              <ButtonLink href="/demo" variant="secondary" size="lg">
                Book a free demo
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-col gap-2 text-[14px] sm:flex-row sm:gap-6" aria-label="What's available">
              <li className="flex items-center gap-2 text-soft">
                <span className="h-2 w-2 rounded-full bg-brass" aria-hidden="true" />
                <span>
                  <span className="text-chalk">Available now:</span> website receptionist
                </span>
              </li>
              <li className="flex items-center gap-2 text-mute">
                <span className="h-2 w-2 rounded-full border border-mute" aria-hidden="true" />
                <span>
                  <span className="text-soft">Coming soon:</span> WhatsApp and phone
                </span>
              </li>
            </ul>
          </div>

          <LiveDemo />
        </section>

        <section id="how-it-works" aria-labelledby="how-title" className="grid scroll-mt-6 gap-12 border-t border-line py-20 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div>
            <h2 id="how-title" className="type-display text-[30px] text-chalk">
              How it works
            </h2>
            <ol className="mt-8 space-y-7">
              {steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[2.25rem_1fr] gap-x-4">
                  <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full border border-brass/50 text-[14px] font-medium text-brass">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-[17px] font-medium text-chalk">{s.title}</h3>
                    <p className="mt-1.5 max-w-[52ch] text-[15px] leading-relaxed text-soft">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <DashboardPreview />
        </section>

        <section aria-labelledby="rules-title" className="grid gap-12 border-t border-line py-20 lg:grid-cols-[1fr_1.4fr]">
          <h2 id="rules-title" className="type-display max-w-[14ch] text-[30px] text-chalk">
            It won't make things up.
          </h2>
          <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {rules.map((r) => (
              <li key={r} className="border-l-2 border-brass pl-4 text-[15.5px] leading-relaxed text-soft">
                {r}
              </li>
            ))}
          </ul>
        </section>

        <section id="channels" aria-labelledby="channels-title" className="scroll-mt-6 border-t border-line py-20">
          <div className="max-w-2xl">
            <h2 id="channels-title" className="type-display text-[30px] text-chalk">
              What you can use today
            </h2>
            <p className="mt-3 text-[16px] leading-relaxed text-soft">
              One receptionist with the same knowledge and rules on every channel. The website receptionist is live now. WhatsApp and phone are
              being built, and you can join their waitlists.
            </p>
          </div>
          <div className="mt-10 divide-y divide-line border-y border-line">
            <div className="grid gap-3 py-7 md:grid-cols-[260px_1fr] md:gap-8">
              <div>
                <h3 className="text-[17px] font-medium text-chalk">Website receptionist</h3>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-brass">
                  <span className="h-1.5 w-1.5 rounded-full bg-brass" aria-hidden="true" />
                  Available now
                </p>
              </div>
              <div>
                <p className="max-w-[60ch] text-[15px] leading-relaxed text-soft">
                  A chat page you can share anywhere, plus a chat button for your own website. Answers prices, services, opening times and
                  location, and shares your booking link.
                </p>
                <TryDemoButton className="mt-2 inline-block py-1.5 text-[14px] text-brass underline-offset-4 hover:underline">
                  Try it in the live demo
                </TryDemoButton>
              </div>
            </div>
            <div className="grid gap-3 py-7 md:grid-cols-[260px_1fr] md:gap-8">
              <div>
                <h3 className="text-[17px] font-medium text-chalk">WhatsApp receptionist</h3>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-mute">
                  <span className="h-1.5 w-1.5 rounded-full border border-mute" aria-hidden="true" />
                  Coming soon
                </p>
              </div>
              <div className="space-y-4">
                <p className="max-w-[60ch] text-[15px] leading-relaxed text-soft">
                  The same knowledge and rules, answering on your business WhatsApp number. Not available yet.
                </p>
                <WaitlistButton type="whatsapp_waitlist" label="Join the WhatsApp waitlist" />
              </div>
            </div>
            <div className="grid gap-3 py-7 md:grid-cols-[260px_1fr] md:gap-8">
              <div>
                <h3 className="text-[17px] font-medium text-chalk">Phone receptionist</h3>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-mute">
                  <span className="h-1.5 w-1.5 rounded-full border border-mute" aria-hidden="true" />
                  Coming soon
                </p>
              </div>
              <div className="space-y-4">
                <p className="max-w-[60ch] text-[15px] leading-relaxed text-soft">
                  Answers calls when you're mid-cut and passes them to you when it should. Not available yet.
                </p>
                <WaitlistButton type="phone_waitlist" label="Join the phone waitlist" />
              </div>
            </div>
          </div>
        </section>

        <Testimonials />
        <PricingSection />
        <ComparisonTable />
        <PricingFaq />
      </main>

      <footer className="border-t border-line py-10 text-sm text-mute">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-sm leading-relaxed">AI receptionist for independent UK barbershops.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="#demo" className="hover:text-chalk">
              Live demo
            </a>
            <a href="#pricing" className="hover:text-chalk">
              Pricing
            </a>
            <Link href="/demo" className="hover:text-chalk">
              Book a free demo
            </Link>
            <Link href="/privacy" className="hover:text-chalk">
              Privacy
            </Link>
            <Link href="/sign-in" className="hover:text-chalk">
              Sign in
            </Link>
          </nav>
        </div>
        <p className="mt-8 max-w-2xl text-xs leading-relaxed">
          Each shop's information and conversations are kept separate from every other shop's.{" "}
          <Link href="/privacy" className="text-soft underline-offset-4 hover:underline">
            How we handle data
          </Link>
        </p>
      </footer>
    </div>
  );
}
