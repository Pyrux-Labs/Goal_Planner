"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";

/**
 * Dark/light toggle. Radio group so keyboard and screen readers get it for free.
 * The server does not know the stored theme, so it renders the default (dark).
 */
export function ThemeSwitch() {
  const t = useTranslations("settings");
  const { theme, setTheme } = useTheme();

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{t("theme")}</legend>
      <div className="flex gap-2">
        {(["dark", "light"] as const).map((value) => (
          <label
            key={value}
            className="flex h-11 flex-1 cursor-pointer items-center gap-2 rounded-control border border-line bg-raised px-3 has-checked:border-accent"
          >
            <input
              type="radio"
              name="theme"
              value={value}
              checked={(theme ?? "dark") === value}
              suppressHydrationWarning
              onChange={() => setTheme(value)}
              className="accent-accent"
            />
            {t(value)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
