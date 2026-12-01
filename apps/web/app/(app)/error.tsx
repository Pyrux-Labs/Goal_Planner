"use client";

import { useTranslations } from "next-intl";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("today");
  return (
    <main id="main" className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-8">
      <div role="alert" className="flex flex-col gap-2 rounded-[22px] bg-surface p-6">
        <h1 className="text-xl font-semibold">{t("errorTitle")}</h1>
        <p className="text-muted">{t("errorBody")}</p>
        <button
          type="button"
          onClick={reset}
          className="mt-3 h-11 self-start rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong"
        >
          {t("retry")}
        </button>
      </div>
    </main>
  );
}
