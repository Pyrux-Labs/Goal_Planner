"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";

/**
 * One-click dark/light switch for the shell (Settings keeps the labelled radio group).
 * Icon and label are picked by CSS from `data-theme`, so the server HTML is right for both themes.
 */
export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  const t = useTranslations("settings");
  const { resolvedTheme, setTheme } = useTheme();
  const text = withLabel ? "truncate" : "sr-only";
  return (
    <button
      type="button"
      onClick={() => {
        setTheme(resolvedTheme === "light" ? "dark" : "light");
      }}
      className="flex h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-semibold text-muted transition-colors hover:bg-raised hover:text-text"
    >
      <span className="grid size-5 shrink-0 place-items-center">
        <Sun className="size-5 light:hidden" strokeWidth={1.75} />
        <Moon className="hidden size-5 light:block" strokeWidth={1.75} />
      </span>
      <span className={`${text} light:hidden`}>{t("light")}</span>
      <span className={`${text} hidden light:inline`}>{t("dark")}</span>
    </button>
  );
}
