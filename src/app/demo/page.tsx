import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { DemoForm } from "@/components/marketing/demo-form";
import { isDemoPackage } from "@/lib/validation/demo";

export const metadata = {
  title: "Book a free demo",
  description: "See the Zagency AI receptionist answer with your own barbershop's prices and opening times. Book a free demo.",
  alternates: { canonical: "/demo" },
};

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const { package: requested } = await searchParams;

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 py-8 sm:px-8">
      <Link href="/" className="w-fit rounded-md">
        <Wordmark />
      </Link>
      <div className="grid flex-1 gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:py-20">
        <div>
          <h1 className="type-display text-[36px] text-chalk sm:text-[44px]">Book a free demo</h1>
          <p className="mt-4 max-w-md text-[16px] leading-relaxed text-soft">
            Tell us about your shop and we'll arrange a time to show you the receptionist answering with your own prices and opening times.
          </p>
          <p className="mt-6 max-w-md text-[14px] leading-relaxed text-mute">
            The website receptionist is available now. WhatsApp and phone are coming soon, and we can talk you through what's planned.
          </p>
          <Link href="/#pricing" className="mt-6 inline-block text-[14px] text-brass underline-offset-4 hover:underline">
            Back to pricing
          </Link>
        </div>
        <div className="rounded-2xl border border-line bg-charcoal p-6 sm:p-8">
          <DemoForm defaultPackage={isDemoPackage(requested) ? requested : "unsure"} />
        </div>
      </div>
    </main>
  );
}
