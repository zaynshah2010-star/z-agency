import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";

/** Shown in place of a feature the shop's package doesn't include. */
export function PlanLock({ title, children, compact = false }: { title: string; children: ReactNode; compact?: boolean }) {
  return (
    <div className={compact ? "px-5 py-6 sm:px-6" : "rounded-2xl border border-line bg-charcoal px-6 py-12 text-center"}>
      <div className={compact ? "flex items-start gap-3" : ""}>
        <span className={compact ? "mt-0.5 text-mute" : "mx-auto grid h-11 w-11 place-items-center rounded-full border border-line-strong text-mute"}>
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className={compact ? "min-w-0" : "mt-4"}>
          <p className={compact ? "text-sm font-medium text-chalk" : "type-display text-[20px] text-chalk"}>{title}</p>
          <p className={compact ? "mt-1 text-[13px] leading-relaxed text-mute" : "mx-auto mt-2 max-w-md text-sm leading-relaxed text-mute"}>{children}</p>
          <ButtonLink href="/dashboard/package" variant="secondary" size={compact ? "sm" : "md"} className={compact ? "mt-3" : "mt-6"}>
            See packages
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
