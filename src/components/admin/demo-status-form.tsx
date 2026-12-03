"use client";

import { ChevronDown } from "lucide-react";
import { useTransition } from "react";
import { setDemoRequestStatus } from "@/app/admin/actions";
import { inputClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const STATUSES = [
  ["new", "New"],
  ["contacted", "Contacted"],
  ["closed", "Closed"],
] as const;

export function DemoStatusForm({ id, status }: { id: string; status: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="relative w-[140px]">
      <label htmlFor={`demo-status-${id}`} className="sr-only">
        Request status
      </label>
      <select
        id={`demo-status-${id}`}
        defaultValue={status}
        disabled={pending}
        onChange={(e) => {
          const fd = new FormData();
          fd.set("id", id);
          fd.set("status", e.target.value);
          startTransition(() => setDemoRequestStatus(fd));
        }}
        className={cn(inputClass, "h-9 appearance-none pr-8 text-[13px]", pending && "opacity-60")}
      >
        {STATUSES.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-mute" aria-hidden="true" />
    </div>
  );
}
