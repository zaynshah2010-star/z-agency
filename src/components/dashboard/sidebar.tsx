"use client";

import {
  ExternalLink,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { Wordmark } from "@/components/brand";
import { cn } from "@/lib/utils";
import { LanguageSwitcher } from "@/components/site/language-switcher";
import { useDashT } from "./dash-lang";
import { PAGE_ICON, PAGE_TINT } from "./nav-icons";

const NAV = [
  { href: "/dashboard", label: "Home", icon: PAGE_ICON["/dashboard"] },
  { href: "/dashboard/conversations", label: "Chats", icon: PAGE_ICON["/dashboard/conversations"] },
  { href: "/dashboard/handovers", label: "Needs you", icon: PAGE_ICON["/dashboard/handovers"] },
  { href: "/dashboard/takings", label: "Sales", icon: PAGE_ICON["/dashboard/takings"] },
  { href: "/dashboard/business", label: "My shop", icon: PAGE_ICON["/dashboard/business"] },
  { href: "/dashboard/services", label: "Prices", icon: PAGE_ICON["/dashboard/services"] },
  { href: "/dashboard/faqs", label: "Questions", icon: PAGE_ICON["/dashboard/faqs"] },
  { href: "/dashboard/settings", label: "Assistant", icon: PAGE_ICON["/dashboard/settings"] },
  { href: "/dashboard/package", label: "Account", icon: PAGE_ICON["/dashboard/package"] },
];

export function Sidebar({
  businessName,
  chatUrl,
  openHandovers,
  email,
  isAdmin = false,
  planLabel,
  handoversIncluded,
  locked = [],
}: {
  businessName: string;
  chatUrl: string;
  openHandovers: number;
  email: string;
  isAdmin?: boolean;
  planLabel: string;
  /** False until the shop is live. */
  handoversIncluded: boolean;
  /** Pages the subscription status doesn't open (enforced on the server; marked here so it isn't a surprise). */
  locked?: string[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { t, lang } = useDashT();

  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => (href === "/dashboard" ? pathname === href : pathname.startsWith(href));

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5" aria-label={t("Dashboard")}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex h-12 items-center gap-3.5 rounded-xl px-3 text-[15.5px] transition-colors",
              active ? "bg-graphite text-chalk" : "text-mute hover:bg-graphite/60 hover:text-chalk",
            )}
          >
            {active ? <span className="absolute -start-4 top-3 h-6 w-[3px] rounded-e bg-brass" aria-hidden="true" /> : null}
            <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", PAGE_TINT[href])} aria-hidden="true">
              <Icon className="h-5 w-5" />
            </span>
            <span className="flex-1">{t(label)}</span>
            {locked.includes(href) ? (
              <Lock className="h-3.5 w-3.5 text-mute" aria-label={t("Not available on your current subscription")} />
            ) : null}
            {!locked.includes(href) && href === "/dashboard/handovers" && handoversIncluded && openHandovers > 0 ? (
              <span className="tnum rounded-full bg-brass px-1.5 text-[11px] font-semibold leading-[18px] text-ink" aria-label={t("{n} open", { n: openHandovers })}>
                {openHandovers}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="px-3">
        <p className="truncate text-[13.5px] font-medium text-chalk">{businessName}</p>
        <p className="truncate text-xs text-mute">{email}</p>
        <Link href="/dashboard/package" className="mt-1 inline-block text-xs text-brass hover:underline">
          {planLabel}
        </Link>
      </div>
      {isAdmin ? (
        <Link href="/admin" className="flex h-9 items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-brass transition-colors hover:bg-graphite">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {t("Admin panel")}
        </Link>
      ) : null}
      <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="flex h-9 items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-soft transition-colors hover:bg-graphite hover:text-chalk">
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
        {t("Open chat page")}
      </a>
      <div className="px-1">
        <LanguageSwitcher lang={lang} label={t("Language")} />
      </div>
      <form action={signOut}>
        <button type="submit" className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] text-soft transition-colors hover:bg-graphite hover:text-chalk">
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t("Sign out")}
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-ink/90 px-4 backdrop-blur lg:hidden">
        <Link href="/dashboard" aria-label={t("Home")}>
          <Wordmark />
        </Link>
        <button type="button" onClick={() => setOpen(true)} aria-label={t("Open menu")} aria-expanded={open} className="grid h-10 w-10 place-items-center rounded-[10px] text-soft hover:bg-graphite">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("Menu")}>
          <button type="button" aria-label={t("Close menu")} className="absolute inset-0 bg-black/60 animate-fade" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 flex w-[280px] flex-col gap-6 border-e border-line bg-charcoal px-4 py-5 animate-rise">
            <div className="flex items-center justify-between px-1">
              <Wordmark />
              <button type="button" onClick={() => setOpen(false)} aria-label={t("Close menu")} className="grid h-9 w-9 place-items-center rounded-[10px] text-mute hover:bg-graphite">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
            {footer}
          </div>
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-e border-line bg-charcoal/60 px-4 py-6 lg:flex">
        <Link href="/dashboard" className="px-2" aria-label={t("Home")}>
          <Wordmark />
        </Link>
        {nav}
        {footer}
      </aside>
    </>
  );
}
