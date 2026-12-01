"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * App-wide keys: N new item (on the focused or shown day), T today,
 * ⌘K / Ctrl+K quick add. Esc is the native dialog close.
 */
export function Shortcuts({ today }: { today: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  // Subscribes to a browser event (not data fetching or animation).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        const open = document.getElementById("quick-add-open");
        if (open) {
          e.preventDefault();
          open.click();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector("dialog[open]")) return;
      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        const focused = document.activeElement?.closest<HTMLElement>("[data-date]")?.dataset.date;
        const date = focused ?? params.get("d") ?? today;
        router.push(`/items/new?date=${date}` as Route);
      } else if (key === "t") {
        e.preventDefault();
        if (pathname === "/calendar") {
          const view = params.get("view") === "week" ? "week" : "month";
          router.push(`/calendar?view=${view}&d=${today}` as Route);
        } else {
          router.push("/");
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [router, pathname, params, today]);

  return null;
}
