import type { ReactNode } from "react";
import { HANDOVER_STATUS_LABELS, type HandoverStatus } from "@/lib/ai/types";
import { cn } from "@/lib/utils";
import type { Translate } from "@/lib/i18n/translate";

const tones = {
  brass: "text-brass bg-brass/10 border-brass/25",
  steel: "text-steel bg-steel/10 border-steel/25",
  sage: "text-sage bg-sage/10 border-sage/25",
  ember: "text-ember bg-ember/10 border-ember/25",
  mute: "text-soft bg-graphite border-line-strong",
} as const;

export function Badge({ tone = "mute", children, dot = true }: { tone?: keyof typeof tones; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone])}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

const statusTone: Record<HandoverStatus, keyof typeof tones> = { new: "brass", in_progress: "steel", resolved: "sage" };

export function HandoverStatusBadge({ status, t = (s) => s }: { status: HandoverStatus; t?: Translate }) {
  return <Badge tone={statusTone[status]}>{t(HANDOVER_STATUS_LABELS[status])}</Badge>;
}
