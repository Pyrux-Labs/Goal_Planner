const WEEK = ["L", "M", "M", "J", "V", "S", "D"] as const;
const DONE = [true, true, false, true, true, true, false] as const;

export default function ComingSoon() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-6 py-16">
      <p className="font-mono text-xs tracking-wide text-gold">GOAL PLANNER · v2.0</p>
      <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-pearl sm:text-5xl">
        Lo estamos rehaciendo de cero.
      </h1>
      <p className="mt-5 text-base leading-relaxed text-sand">
        Goals, hábitos medibles y eventos en un solo calendario, con recordatorios y conexión con tu asistente
        de IA. Volvemos pronto.
      </p>
      <p className="mt-2 text-sm text-sand/70" lang="en">
        Goal Planner is being rebuilt from scratch. Back soon.
      </p>

      <div
        aria-hidden="true"
        className="mt-12 flex w-fit gap-2 rounded-2xl border border-pearl/10 bg-ink-900/80 p-3"
      >
        {WEEK.map((day, i) => (
          <div key={i} className="flex w-8 flex-col items-center gap-2">
            <span className="font-mono text-[11px] text-sand/60">{day}</span>
            <span
              className={
                DONE[i]
                  ? "size-6 rounded-md bg-coral"
                  : "size-6 rounded-md border border-pearl/15 bg-ink-800"
              }
            />
          </div>
        ))}
      </div>

      <footer className="mt-16 text-xs text-sand/50">
        Un proyecto de{" "}
        <a className="underline decoration-sand/30 underline-offset-4 hover:text-pearl" href="https://pyrux.com.ar">
          Pyrux
        </a>
      </footer>
    </main>
  );
}
