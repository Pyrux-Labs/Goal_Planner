import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ForgetOfflinePages } from "@/components/account/forget-offline-pages";
import { ClientMessages } from "@/components/client-messages";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { YearGalaxy } from "@/components/stats/year-galaxy";
import { Logo } from "@/components/ui/logo";
import { StarField } from "@/components/ui/star-field";
import { sampleYear } from "@/lib/sample-year";

/** Sign in / sign up: the form on the left, the year sky on the right (desktop); just the form on a phone. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth");
  const today = new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));

  return (
    <ClientMessages namespaces={["auth", "errors", "shell"]}>
      <ForgetOfflinePages />
      <StarField intensity="full" />
      <div className="relative z-1 grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col">
          <header className="flex items-center justify-between px-5 py-5 sm:px-8">
            <Logo size="md" />
            <LanguageSwitcher />
          </header>
          <main id="main" className="mx-auto flex w-full max-w-sm grow flex-col justify-center px-5 pt-4 pb-16">
            {children}
          </main>
        </div>
        <aside className="hidden flex-col justify-center gap-10 border-l border-line bg-surface/40 px-12 py-16 lg:flex xl:px-20">
          <YearGalaxy
            year={year}
            days={sampleYear(year, today)}
            today={today}
            label={t("asideTitle")}
            className="w-full max-w-md self-center"
          />
          <div className="flex max-w-md flex-col gap-3 self-center">
            <p className="font-display text-title font-semibold tracking-tight text-balance">{t("asideTitle")}</p>
            <p className="text-lg text-muted">{t("asideBody")}</p>
          </div>
        </aside>
      </div>
    </ClientMessages>
  );
}
