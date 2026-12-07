"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";

/** One-click dark/light switch for the shell (Settings keeps the labelled radio group). */
export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  const t = useTranslations("settings");
  const { resolvedTheme, setTheme } = useTheme();
  const dark = (resolvedTheme ?? "dark") === "dark";
  const label = dark ? t("light") : t("dark");
  return (
    <button
      type="button"
      onClick={() => {
        setTheme(dark ? "light" : "dark");
      }}
      aria-label={label}
      suppressHydrationWarning
      className="flex h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-semibold text-muted transition-colors hover:bg-raised hover:text-text"
    >
      <span suppressHydrationWarning className="grid size-5 shrink-0 place-items-center">
        {dark ? <Sun className="size-5" strokeWidth={1.75} /> : <Moon className="size-5" strokeWidth={1.75} />}
      </span>
      {withLabel ? (
        <span suppressHydrationWarning className="truncate">
          {label}
        </span>
      ) : null}
    </button>
  );
}
