import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "w-full rounded-[10px] border border-line bg-ink/70 px-3 text-sm text-chalk placeholder:text-mute/70 transition-[border-color,box-shadow] duration-150 hover:border-line-strong focus:border-brass/70 focus:outline-none focus:ring-2 focus:ring-brass/20 disabled:opacity-50";

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-soft">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-mute">{hint}</p> : null}
    </div>
  );
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(inputClass, "h-10 appearance-none pr-8", className)} {...props} />;
}

/** A labelled on/off switch backed by a real checkbox, so it works inside plain forms. */
export function Switch({
  name,
  defaultChecked,
  label,
  description,
  id,
}: {
  name: string;
  defaultChecked?: boolean;
  label: string;
  description?: string;
  id: string;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-6">
      <span className="flex flex-col gap-1">
        <span className="text-sm font-medium text-chalk">{label}</span>
        {description ? <span className="text-[13px] leading-relaxed text-mute">{description}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full border border-line-strong bg-graphite transition-colors duration-150 peer-checked:border-brass peer-checked:bg-brass peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass" />
        <span className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-soft transition-transform duration-150 peer-checked:translate-x-5 peer-checked:bg-ink" />
      </span>
    </label>
  );
}
