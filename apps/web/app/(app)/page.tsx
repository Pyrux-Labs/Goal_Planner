import { useTranslations } from "next-intl";

export default function TodayPage() {
  const t = useTranslations("shell");

  return (
    <main id="main" className="mx-auto flex max-w-xl flex-col px-4 py-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("today")}</h1>
      <p className="mt-6 rounded-2xl bg-surface p-5 text-muted">{t("empty")}</p>
    </main>
  );
}
