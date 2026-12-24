"use client";

import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { LogoMark } from "@/components/ui/logo";
import { Tooltip } from "@/components/ui/tooltip";
import { LanguageSwitcher } from "./language-switcher";
import { NAV_ICONS, type NavIconName } from "./nav-icon";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";
import { ThemeToggle } from "./theme-toggle";

export interface ShellNavItem {
  href: Route;
  label: string;
  icon: NavIconName;
}

interface AppFrameProps {
  items: readonly ShellNavItem[];
  settings: ShellNavItem;
  initialCollapsed: boolean;
  /** Avatar + name block (server-rendered), linked to the profile. */
  account: ReactNode;
  accountHref: Route;
  accountLabel: string;
  children: ReactNode;
}

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/** Settings and the full-page forms have a "Save" of their own: on phones the floating "new" would sit on top of it. */
const hasOwnSave = (pathname: string) => /^\/(settings|goals\/|items\/)/.test(pathname);

/** Opens the global quick-add dialog (components/today/quick-add). */
export const openQuickAdd = () => {
  window.dispatchEvent(new Event("gp:quick-add"));
};

/**
 * Desktop: a left rail that expands to icons + labels (the choice is kept in
 * a cookie, so the server renders it without a flash). Phones: a top bar and
 * a bottom tab bar, with a floating "new" button.
 */
export function AppFrame({ items, settings, initialCollapsed, account, accountHref, accountLabel, children }: AppFrameProps) {
  const t = useTranslations("shell");
  const tn = useTranslations("nav");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }

  const row = (active: boolean) =>
    `flex h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors ${
      active ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-raised hover:text-text"
    }`;

  return (
    <>
      <a
        href="#main"
        className="sr-only bg-raised text-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:px-3 focus:py-2"
      >
        {t("skip")}
      </a>

      {/* Desktop rail */}
      <aside
        aria-label={tn("main")}
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface/90 px-3 py-4 transition-[width] duration-300 ease-out-expo md:flex ${
          collapsed ? "w-19" : "w-64"
        }`}
      >
        <div className={`flex items-center ${collapsed ? "flex-col gap-3" : "justify-between gap-2 pl-1.5"}`}>
          <Link href="/" aria-label="Goal Planner" className="group flex min-w-0 items-center gap-2.5 rounded-control">
            <LogoMark className="size-10 shrink-0 transition-transform duration-300 ease-out-expo group-hover:-rotate-12" />
            {collapsed ? null : <span className="truncate font-display text-base font-semibold tracking-tight">Goal Planner</span>}
          </Link>
          <Tooltip label={collapsed ? t("expand") : t("collapse")} disabled={!collapsed}>
            <button
              type="button"
              onClick={toggle}
              aria-expanded={!collapsed}
              aria-label={collapsed ? t("expand") : t("collapse")}
              className="grid size-9 place-items-center rounded-control text-faint transition-colors hover:bg-raised hover:text-text"
            >
              {collapsed ? <PanelLeftOpen className="size-4.5" strokeWidth={1.75} /> : <PanelLeftClose className="size-4.5" strokeWidth={1.75} />}
            </button>
          </Tooltip>
        </div>

        <Tooltip label={t("new")} disabled={!collapsed}>
          <button
            type="button"
            onClick={openQuickAdd}
            aria-label={collapsed ? t("new") : undefined}
            aria-keyshortcuts="Meta+K Control+K"
            className={`mt-6 flex h-11 w-full items-center gap-3 rounded-control bg-ember px-3 text-sm font-bold text-on-accent shadow-panel transition-[filter] hover:brightness-110 ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            <Plus className="size-5 shrink-0" strokeWidth={2.25} />
            {collapsed ? null : (
              <>
                <span className="grow text-left">{t("new")}</span>
                <kbd className="rounded-md bg-on-accent/15 px-1.5 py-0.5 font-sans text-[11px] font-bold">⌘K</kbd>
              </>
            )}
          </button>
        </Tooltip>

        <nav aria-label={tn("main")} className="mt-6 flex flex-col gap-1">
          {items.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item.href);
            return (
              <Tooltip key={item.href} label={item.label} disabled={!collapsed}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={`${row(active)} ${collapsed ? "justify-center px-0" : ""}`}
                >
                  <Icon className="size-5 shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                  {collapsed ? null : <span className="truncate">{item.label}</span>}
                </Link>
              </Tooltip>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
          {collapsed ? null : <LanguageSwitcher className="mb-2 self-start" />}
          <Tooltip label={t("theme")} disabled={!collapsed}>
            <div className={`w-full ${collapsed ? "[&>button]:justify-center [&>button]:px-0" : ""}`}>
              <ThemeToggle withLabel={!collapsed} />
            </div>
          </Tooltip>
          {(() => {
            const Icon = NAV_ICONS[settings.icon];
            const active = isActive(pathname, settings.href);
            return (
              <Tooltip label={settings.label} disabled={!collapsed}>
                <Link
                  href={settings.href}
                  aria-current={active ? "page" : undefined}
                  aria-label={collapsed ? settings.label : undefined}
                  className={`${row(active)} ${collapsed ? "justify-center px-0" : ""}`}
                >
                  <Icon className="size-5 shrink-0" strokeWidth={1.75} />
                  {collapsed ? null : <span className="truncate">{settings.label}</span>}
                </Link>
              </Tooltip>
            );
          })()}
          <Tooltip label={accountLabel} disabled={!collapsed}>
            <Link
              href={accountHref}
              aria-label={accountLabel}
              className={`mt-1 flex items-center gap-3 rounded-control p-1.5 transition-colors hover:bg-raised ${collapsed ? "justify-center" : ""} ${
                collapsed ? "[&_[data-account-name]]:hidden" : ""
              }`}
            >
              {account}
            </Link>
          </Tooltip>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur-md md:hidden">
        <Link href="/" aria-label="Goal Planner" className="flex items-center gap-2 rounded-control">
          <LogoMark className="size-9" />
          <span className="font-display text-base font-semibold tracking-tight">Goal Planner</span>
        </Link>
        <div className="flex items-center gap-1">
          <Link
            href={settings.href}
            aria-label={settings.label}
            className="grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
          >
            <NAV_ICONS.settings className="size-5" strokeWidth={1.75} />
          </Link>
          <Link href={accountHref} aria-label={accountLabel} className="grid size-11 place-items-center rounded-full [&_[data-account-name]]:hidden">
            {account}
          </Link>
        </div>
      </header>

      <div className={`relative z-1 transition-[padding] duration-300 ease-out-expo ${collapsed ? "md:pl-19" : "md:pl-64"}`}>{children}</div>

      {/* Phone: floating new + tab bar */}
      {hasOwnSave(pathname) ? null : (
        <button
          type="button"
          onClick={openQuickAdd}
          aria-label={t("new")}
          className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-30 grid size-14 place-items-center rounded-full bg-ember text-on-accent shadow-pop transition-transform active:scale-95 md:hidden"
        >
          <Plus className="size-6" strokeWidth={2.25} />
        </button>
      )}
      <nav
        aria-label={tn("main")}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-bg/92 px-1 pt-1.5 pb-[max(env(safe-area-inset-bottom),10px)] backdrop-blur-md md:hidden"
      >
        {items.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-13 flex-col items-center justify-center gap-1 rounded-control text-[11px] font-bold transition-colors ${
                active ? "text-accent-text" : "text-faint"
              }`}
            >
              <Icon className="size-5.5" strokeWidth={active ? 2.1 : 1.75} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
