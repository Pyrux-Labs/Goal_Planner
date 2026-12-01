import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import month from "@/public/landing/month-desktop.webp";
import stats from "@/public/landing/stats.webp";
import today from "@/public/landing/today.webp";
import week from "@/public/landing/week-desktop.webp";

// Served at "/" for signed-out visitors (proxy rewrite); signed-in users get the app there.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

const phone = "w-full max-w-[17rem] rounded-[2rem] border border-line shadow-2xl shadow-black/40";

export default async function WelcomePage() {
  const t = await getTranslations("landing");


  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="whitespace-nowrap text-sm font-semibold text-gold">Goal Planner</span>
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/login" className="rounded-xl px-3 py-2 text-muted hover:text-text">
            {t("login")}
          </Link>
          <Link href="/signup" className="rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent hover:bg-accent-strong">
            {t("signup")}
          </Link>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-8 pb-20 md:grid-cols-[1.2fr_1fr] md:pt-16">
          <div>
            <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">{t("headline")}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted text-pretty">{t("lede")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-2xl bg-accent px-6 py-3.5 font-semibold text-on-accent hover:bg-accent-strong">
                {t("cta")}
              </Link>
              <Link href="/login" className="rounded-2xl border border-line px-6 py-3.5 font-semibold hover:bg-raised">
                {t("haveAccount")}
              </Link>
            </div>
            <p className="mt-4 text-sm text-faint">{t("free")}</p>
          </div>
          <div className="flex justify-center md:justify-end">
            <Image src={today} alt={t("todayAlt")} priority sizes="17rem" className={phone} />
          </div>
        </section>

        {/* Quick add */}
        <section className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-16">
            <p className="text-sm font-semibold text-gold">{t("quickKicker")}</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance">{t("quickTitle")}</h2>
            <ul className="mt-8 grid gap-3 sm:grid-cols-3">
              {(["quick1", "quick2", "quick3"] as const).map((k) => (
                <li key={k} className="rounded-2xl bg-raised p-4">
                  <p className="font-mono text-sm">{t(`${k}.in`)}</p>
                  <p className="mt-2 text-sm text-muted">→ {t(`${k}.out`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Features with real screenshots */}
        <section className="mx-auto max-w-6xl px-5 pt-20">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">{t("habits.title")}</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted text-pretty">{t("habits.body")}</p>
          <Image src={week} alt={t("habits.alt")} sizes="(min-width: 72rem) 70rem, 100vw" className="mt-10 w-full rounded-2xl border border-line" />
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 md:grid-cols-2">
          <div className="md:order-2">
            <h2 className="text-3xl font-semibold tracking-tight text-balance">{t("stats.title")}</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted text-pretty">{t("stats.body")}</p>
          </div>
          <div className="flex justify-center">
            <Image src={stats} alt={t("stats.alt")} sizes="17rem" className={phone} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">{t("desktop.title")}</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{t("desktop.body")}</p>
          <Image src={month} alt={t("desktop.alt")} sizes="(min-width: 72rem) 70rem, 100vw" className="mt-10 w-full rounded-2xl border border-line" />
        </section>

        {/* AI + friends */}
        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-20 md:grid-cols-2">
          <div className="rounded-[22px] bg-surface p-6">
            <h2 className="text-xl font-semibold">{t("ai.title")}</h2>
            <p className="mt-3 leading-relaxed text-muted">{t("ai.body")}</p>
            <Link href="/docs/connect" className="mt-4 inline-block text-sm font-semibold text-accent-text underline-offset-4 hover:underline">
              {t("ai.link")}
            </Link>
          </div>
          <div className="rounded-[22px] bg-surface p-6">
            <h2 className="text-xl font-semibold">{t("friends.title")}</h2>
            <p className="mt-3 leading-relaxed text-muted">{t("friends.body")}</p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">{t("closing")}</h2>
          <Link href="/signup" className="mt-8 inline-block rounded-2xl bg-accent px-6 py-3.5 font-semibold text-on-accent hover:bg-accent-strong">
            {t("cta")}
          </Link>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-faint">
          <p>
            {t.rich("madeBy", {
              pyrux: (chunks) => (
                <a className="underline decoration-ghost underline-offset-4 hover:text-text" href="https://pyrux.com.ar">
                  {chunks}
                </a>
              ),
            })}
          </p>
          <nav className="flex gap-4">
            <Link href="/legal/privacy" className="hover:text-text">{t("privacy")}</Link>
            <Link href="/legal/terms" className="hover:text-text">{t("terms")}</Link>
            <Link href="/docs/api" className="hover:text-text">API</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
