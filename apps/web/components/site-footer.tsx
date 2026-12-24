import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ClientMessages } from "@/components/client-messages";
import { LanguageSwitcher } from "@/components/shell/language-switcher";

/** Public pages' footer (landing, coming soon, legal): made by Pyrux, legal links, language, ©. */
export async function SiteFooter() {
  const t = await getTranslations("landing.footer");
  const link = "rounded-control text-muted transition-colors hover:text-text";
  return (
    <footer className="relative z-1 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-5 py-10 text-center text-sm">
        <p className="font-semibold text-muted">
          {t.rich("madeBy", {
            pyrux: (chunks) => (
              <a href="https://pyrux.com.ar" className="font-bold text-accent-text no-underline hover:brightness-110">
                {chunks}
              </a>
            ),
          })}
        </p>
        <nav aria-label={t("nav")} className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <Link href="/legal/privacy" className={link}>
            {t("privacy")}
          </Link>
          <Link href="/legal/terms" className={link}>
            {t("terms")}
          </Link>
          <Link href="/docs/api" className={link}>
            {t("api")}
          </Link>
          <ClientMessages namespaces={["shell"]}>
            <LanguageSwitcher />
          </ClientMessages>
        </nav>
        <p className="text-xs text-faint">{t("rights", { year: new Date().getFullYear() })}</p>
      </div>
    </footer>
  );
}
