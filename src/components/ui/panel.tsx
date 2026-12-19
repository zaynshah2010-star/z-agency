import { PAGE_ICON, PAGE_TINT } from "@/components/dashboard/nav-icons";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Page heading. `page` (a dashboard path) shows that page's picture from the menu beside the title. */
export function PageHeader({ title, description, actions, page }: { title: string; description?: ReactNode; actions?: ReactNode; page?: string }) {
  const Icon = page ? PAGE_ICON[page] : undefined;
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="type-display flex items-center gap-3 text-[28px] text-chalk sm:text-[34px]">
          {Icon && page ? (
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${PAGE_TINT[page]}`} aria-hidden="true">
              <Icon className="h-7 w-7" />
            </span>
          ) : null}
          {title}
        </h1>
        {description ? <p className="mt-2 text-[15px] leading-relaxed text-mute">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-line bg-charcoal", className)}>
      {title ? (
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-[15px] font-semibold text-chalk">{title}</h2>
            {description ? <p className="mt-1 text-[13px] leading-relaxed text-mute">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className={cn("px-5 py-5 sm:px-6", bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon ? <div className="mb-4 text-mute">{icon}</div> : null}
      <p className="text-[15px] font-medium text-chalk">{title}</p>
      {children ? <div className="mt-1.5 max-w-sm text-sm leading-relaxed text-mute">{children}</div> : null}
    </div>
  );
}
