import { Bot, CalendarCheck, Footprints, Target, Users } from "lucide-react";
import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClientMessages } from "@/components/client-messages";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { SiteFooter } from "@/components/site-footer";
import { YearGalaxy } from "@/components/stats/year-galaxy";
import { buttonClass } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { StarField } from "@/components/ui/star-field";
import { sampleYear } from "@/lib/sample-year";
import enCalendar from "@/public/landing/en/calendar-desktop.webp";
import enGoals from "@/public/landing/en/goals-phone.webp";
import enStats from "@/public/landing/en/stats-desktop.webp";
import enToday from "@/public/landing/en/today-desktop.webp";
import enPhone from "@/public/landing/en/today-phone.webp";
import esCalendar from "@/public/landing/es/calendar-desktop.webp";
import esGoals from "@/public/landing/es/goals-phone.webp";
import esStats from "@/public/landing/es/stats-desktop.webp";
import esToday from "@/public/landing/es/today-desktop.webp";
import esPhone from "@/public/landing/es/today-phone.webp";

// Served at "/" for signed-out visitors (proxy rewrite); signed-in users get the app there.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

type Shot = "today" | "phone" | "calendar" | "stats" | "goals";
const SHOTS: Record<"es" | "en", Record<Shot, StaticImageData>> = {
  es: { today: esToday, phone: esPhone, calendar: esCalendar, stats: esStats, goals: esGoals },
  en: { today: enToday, phone: enPhone, calendar: enCalendar, stats: enStats, goals: enGoals },
};

const STEPS = [
  { key: "step1", Icon: Target },
  { key: "step2", Icon: Footprints },
  { key: "step3", Icon: CalendarCheck },
] as const;

const screen = "w-full rounded-panel border border-line shadow-panel";
const phone = "w-full rounded-sheet border border-line shadow-panel";
const h2 = "font-display text-title font-semibold tracking-tight text-balance sm:text-hero";

export default async function WelcomePage() {
  const [t, locale] = await Promise.all([getTranslations("landing"), getLocale()]);
  const shots = SHOTS[locale === "en" ? "en" : "es"];
  const today = new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-bg text-text">
      <StarField intensity="full" />

      <header className="relative z-1 mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5">
        <span className="sm:hidden">
          <Logo size="md" />
        </span>
        <span className="hidden sm:block">
          <Logo size="lg" />
        </span>
        <nav className="flex items-center gap-2">
          {/* On phones the language lives in the footer and "I have an account" in the hero. */}
          <span className="hidden sm:block">
            <ClientMessages namespaces={["shell"]}>
              <LanguageSwitcher />
            </ClientMessages>
          </span>
          <span className="hidden sm:block">
            <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm" })}>
              {t("login")}
            </Link>
          </span>
          <Link href="/signup" className={buttonClass({ variant: "primary", size: "sm" })}>
            {t("signup")}
          </Link>
        </nav>
      </header>

      <main id="main" className="relative z-1">
        {/* Hero: the promise and the year sky */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-20">
          <div className="flex flex-col gap-6">
            <h1 className="font-display text-hero font-semibold tracking-tight text-balance sm:text-mega">{t("headline")}</h1>
            <p className="max-w-xl text-lg text-muted text-pretty">{t("lede")}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup" className={buttonClass({ variant: "primary", size: "lg" })}>
                {t("cta")}
              </Link>
              <Link href="/login" className={buttonClass({ variant: "secondary", size: "lg" })}>
                {t("haveAccount")}
              </Link>
            </div>
            <p className="text-sm text-faint">{t("free")}</p>
          </div>
          <YearGalaxy year={year} days={sampleYear(year, today)} today={today} label={t("skyLabel")} className="mx-auto w-full max-w-md" />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <Image src={shots.today} alt={t("todayAlt")} priority sizes="(min-width: 72rem) 70rem, 100vw" className={screen} />
        </section>

        {/* How it works: a real sequence */}
        <section className="border-y border-line bg-surface/60">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <p className="text-sm font-bold text-accent-text">{t("howKicker")}</p>
            <h2 className={`mt-3 max-w-2xl ${h2}`}>{t("howTitle")}</h2>
            <ol className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map(({ key, Icon }, i) => (
                <li key={key} className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <span className="grid size-12 place-items-center rounded-control bg-ember text-on-accent">
                      <Icon className="size-6" strokeWidth={1.75} />
                    </span>
                    <span className="tabular font-display text-lg font-semibold text-faint">0{i + 1}</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold">{t(`${key}.title`)}</h3>
                  <p className="text-muted">{t(`${key}.body`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Desktop and phone */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <h2 className={h2}>{t("devicesTitle")}</h2>
            <p className="text-lg text-muted text-pretty">{t("devicesBody")}</p>
          </div>
          <div className="mx-auto grid w-full max-w-md grid-cols-2 items-start gap-4">
            <Image src={shots.phone} alt={t("phoneAlt")} sizes="14rem" className={phone} />
            <Image src={shots.goals} alt="" sizes="14rem" className={`${phone} mt-12`} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <h2 className={`max-w-2xl ${h2}`}>{t("calendarTitle")}</h2>
          <p className="mt-4 max-w-2xl text-lg text-muted text-pretty">{t("calendarBody")}</p>
          <Image src={shots.calendar} alt={t("calendarAlt")} sizes="(min-width: 72rem) 70rem, 100vw" className={`mt-10 ${screen}`} />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <h2 className={`max-w-2xl ${h2}`}>{t("statsTitle")}</h2>
          <p className="mt-4 max-w-2xl text-lg text-muted text-pretty">{t("statsBody")}</p>
          <Image src={shots.stats} alt={t("statsAlt")} sizes="(min-width: 72rem) 70rem, 100vw" className={`mt-10 ${screen}`} />
        </section>

        {/* Friends + AI */}
        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-24 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-panel border border-line bg-panel/80 p-7">
            <Users className="size-7 text-accent-text" strokeWidth={1.75} />
            <h2 className="font-display text-xl font-semibold">{t("friends.title")}</h2>
            <p className="text-muted">{t("friends.body")}</p>
          </div>
          <div className="flex flex-col gap-3 rounded-panel border border-line bg-panel/80 p-7">
            <Bot className="size-7 text-accent-text" strokeWidth={1.75} />
            <h2 className="font-display text-xl font-semibold">{t("ai.title")}</h2>
            <p className="text-muted">{t("ai.body")}</p>
            <Link href="/docs/connect" className="mt-1 w-fit text-sm font-bold text-accent-text hover:underline hover:underline-offset-4">
              {t("ai.link")} →
            </Link>
          </div>
        </section>

        <section className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-5 pb-28 text-center">
          <h2 className={`max-w-2xl ${h2}`}>{t("closing")}</h2>
          <Link href="/signup" className={buttonClass({ variant: "primary", size: "lg" })}>
            {t("cta")}
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
