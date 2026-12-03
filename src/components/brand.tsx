import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Brass tile with two diagonal stripes: a barber's pole, abstracted. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="var(--color-brass)" />
      <path d="M8 25 15 7M16 25 23 7" stroke="var(--color-ink)" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark className="h-6 w-6" />
      <span className="type-display text-[17px] text-chalk">{BRAND.name}</span>
    </span>
  );
}
