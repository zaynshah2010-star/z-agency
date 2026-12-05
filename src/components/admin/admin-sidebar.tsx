"use client";

import { BadgeCheck, CalendarCheck, CreditCard, LayoutDashboard, LogOut, Menu, ScrollText, Store, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { Wordmark } from "@/components/brand";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/businesses", label: "Barbershops", icon: Store },
  { href: "/admin/subscriptions", label: "Subscriptions", icon: BadgeCheck },
  { href: "/admin/payments", label: "Whop payments", icon: CreditCard },
  { href: "/admin/demo-requests", label: "Demos and waitlists", icon: CalendarCheck },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
];

function AdminTag() {
  return <span className="rounded-full border border-brass/40 px-2 py-0.5 text-[11px] font-medium text-brass">Super Admin</span>;
}

export function AdminSidebar({ email, hasOwnShop }: { email: string; hasOwnShop: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5" aria-label="Super Admin">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] transition-colors",
              active ? "bg-graphite text-chalk" : "text-mute hover:bg-graphite/60 hover:text-chalk",
            )}
          >
            {active ? <span className="absolute -left-4 top-2 h-6 w-[3px] rounded-r bg-brass" aria-hidden="true" /> : null}
            <Icon className={cn("h-[18px] w-[18px]", active && "text-brass")} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-line pt-4">
      <p className="truncate px-3 text-xs text-mute">{email}</p>
      {hasOwnShop ? (
        <Link href="/dashboard" className="flex h-9 items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-soft transition-colors hover:bg-graphite hover:text-chalk">
          <Store className="h-4 w-4" aria-hidden="true" />
          My shop dashboard
        </Link>
      ) : null}
      <form action={signOut}>
        <button type="submit" className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-soft transition-colors hover:bg-graphite hover:text-chalk">
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </button>
      </form>
    </div>
  );

  return (
    <>
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-ink/90 px-4 backdrop-blur lg:hidden">
        <span className="flex items-center gap-2">
          <Wordmark />
          <AdminTag />
        </span>
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="grid h-10 w-10 place-items-center rounded-[10px] text-soft hover:bg-graphite">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60 animate-fade" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[280px] flex-col gap-6 border-r border-line bg-charcoal px-4 py-5 animate-rise">
            <div className="flex items-center justify-between px-1">
              <Wordmark />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-[10px] text-mute hover:bg-graphite">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
            {footer}
          </div>
        </div>
      ) : null}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r border-line bg-charcoal/60 px-4 py-6 lg:flex">
        <span className="flex items-center gap-2 px-2">
          <Wordmark />
          <AdminTag />
        </span>
        {nav}
        {footer}
      </aside>
    </>
  );
}
