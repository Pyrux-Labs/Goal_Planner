import { getTranslations } from "next-intl/server";

const WEEK = ["L", "M", "M", "J", "V", "S", "D"] as const;
const DONE = [true, true, false, true, true, true, false] as const;

export async function ComingSoon() {
  const t = await getTranslations("soon");

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold text-gold">{t("title")}</p>
      <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{t("headline")}</h1>
      <p className="mt-5 text-base leading-relaxed text-muted">{t("body")}</p>

      <div aria-hidden="true" className="mt-12 flex w-fit gap-2 rounded-2xl bg-surface p-3">
        {WEEK.map((day, i) => (
          <div key={i} className="flex w-8 flex-col items-center gap-2">
            <span className="text-[11px] text-faint">{day}</span>
            <span className={DONE[i] ? "size-6 rounded-md bg-accent" : "size-6 rounded-md border border-ghost"} />
          </div>
        ))}
      </div>

      <footer className="mt-16 text-xs text-faint">
        {t.rich("madeBy", {
          pyrux: (chunks) => (
            <a className="underline decoration-ghost underline-offset-4 hover:text-text" href="https://pyrux.com.ar">
              {chunks}
            </a>
          ),
        })}
      </footer>
    </main>
  );
}
