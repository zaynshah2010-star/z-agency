"use client";

import { ChevronDown } from "lucide-react";
import { useTransition } from "react";
import { updateHandoverStatus } from "@/app/dashboard/actions";
import { inputClass } from "@/components/ui/form";
import { HANDOVER_STATUS_LABELS, HANDOVER_STATUSES, type HandoverStatus } from "@/lib/ai/types";
import { cn } from "@/lib/utils";
import { useDashT } from "./dash-lang";

/** Status picker that saves as soon as it changes. */
export function HandoverStatusForm({ id, status }: { id: string; status: HandoverStatus }) {
  const [pending, startTransition] = useTransition();
  const { t } = useDashT();

  return (
    <div className="relative w-[150px]">
      <label htmlFor={`status-${id}`} className="sr-only">
        {t("Handover status")}
      </label>
      <select
        id={`status-${id}`}
        defaultValue={status}
        disabled={pending}
        onChange={(e) => {
          const fd = new FormData();
          fd.set("id", id);
          fd.set("status", e.target.value);
          startTransition(() => updateHandoverStatus(fd));
        }}
        className={cn(inputClass, "h-9 appearance-none pe-8 text-[13px]", pending && "opacity-60")}
      >
        {HANDOVER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(HANDOVER_STATUS_LABELS[s])}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute end-2.5 top-2.5 h-4 w-4 text-mute" aria-hidden="true" />
    </div>
  );
}
