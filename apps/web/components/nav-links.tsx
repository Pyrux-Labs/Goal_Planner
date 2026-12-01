"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: Route;
  label: string;
  icon: string;
}

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/** Top links on desktop, a bottom tab bar on phones (same items). */
export function NavLinks({ items, variant }: { items: readonly NavItem[]; variant: "top" | "tabs" }) {
  const pathname = usePathname();

  if (variant === "top") {
    return (
      <>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
            className="rounded-lg px-3 py-2 text-muted hover:bg-raised hover:text-text aria-[current=page]:text-accent-text"
          >
            {item.label}
          </Link>
        ))}
      </>
    );
  }

  return (
    <>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
          className="flex h-[52px] flex-col items-center justify-center gap-[3px] text-[11px] font-semibold text-faint aria-[current=page]:text-accent-text"
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <path d={item.icon} stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {item.label}
        </Link>
      ))}
    </>
  );
}
