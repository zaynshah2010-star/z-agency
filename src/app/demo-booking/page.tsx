import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Demo booking page",
  robots: { index: false, follow: true },
};

/** Where the demo shop's booking link goes. Real shops' receptionists link to their own booking page. */
export default function DemoBookingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 py-8 sm:px-8">
      <Link href="/" className="w-fit rounded-md" aria-label={`${BRAND.name} home`}>
        <Wordmark />
      </Link>
      <div className="flex flex-1 flex-col justify-center py-16">
        <h1 className="type-display text-[34px] text-chalk sm:text-[42px]">This is where your booking page opens</h1>
        <p className="mt-5 text-[16px] leading-relaxed text-soft">
          The Groom Room is a fictional shop, so there's nothing to book here. For a real shop, this link opens their own booking page, such
          as Fresha, Booksy or Square. {BRAND.name} sends customers there; it doesn't make bookings itself.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <ButtonLink href="/#demo" size="lg">
            Back to the demo
          </ButtonLink>
          <ButtonLink href="/demo" variant="secondary" size="lg">
            Book a free demo
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
