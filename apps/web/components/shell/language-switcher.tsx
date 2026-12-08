"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/lib/locale-actions";

const LOCALES = [
  { code: "es", short: "ES", name: "Español" },
  { code: "en", short: "EN", name: "English" },
] as const;

/** ES | EN switch. Works signed in or out; the server keeps the cookie (and profile). */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const t = useTranslations("shell");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="radiogroup"
      aria-label={t("language")}
      aria-busy={pending || undefined}
      className={`inline-flex h-9 shrink-0 items-center rounded-full border border-line bg-raised/70 p-0.5 text-xs font-bold ${className}`}
    >
      {LOCALES.map((l) => {
        const active = current === l.code;
        return (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={l.name}
            lang={l.code}
            disabled={pending}
            onClick={() => {
              if (active) return;
              startTransition(async () => {
                await setLocale(l.code);
                router.refresh();
              });
            }}
            className={`h-full rounded-full px-2.5 transition-colors ${active ? "bg-text text-bg" : "text-muted hover:text-text"}`}
          >
            {l.short}
          </button>
        );
      })}
    </div>
  );
}
