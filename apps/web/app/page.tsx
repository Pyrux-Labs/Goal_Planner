import { useTranslations } from "next-intl";

export default function TodayPage() {
  const t = useTranslations("shell");

  return (
    <>
      <a href="#main" className="sr-only bg-raised text-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:rounded-lg focus:px-3 focus:py-2">
        {t("skip")}
      </a>
      <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("today")}</h1>
        <p className="mt-6 rounded-2xl bg-surface p-5 text-muted">{t("empty")}</p>
      </main>
    </>
  );
}
