"use client";

import { Check, Flame } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { GoalIcon } from "@/components/ui/goal-icon";

const SLIDES = ["goal", "habits", "day"] as const;

function Illustration({ slide }: { slide: (typeof SLIDES)[number] }) {
  const t = useTranslations("onboarding");
  if (slide === "goal") {
    return (
      <div className="flex items-center gap-4 rounded-panel border border-line bg-panel p-5 shadow-panel">
        <GoalIcon icon="footprints" color="accent" size="lg" tone="solid" />
        <div className="flex min-w-0 grow flex-col gap-2">
          <span className="font-display text-lg font-semibold">{t("demoGoal")}</span>
          <span className="h-2 overflow-hidden rounded-full bg-overlay">
            <span className="block h-full w-2/5 rounded-full bg-ember" />
          </span>
        </div>
      </div>
    );
  }
  if (slide === "habits") {
    return (
      <ul className="flex flex-col gap-2 rounded-panel border border-line bg-panel p-4 shadow-panel">
        {[t("demoHabit1"), t("demoHabit2"), t("demoHabit3")].map((h, i) => (
          <li key={h} className="flex min-h-12 items-center gap-3 px-1">
            <span className={`grid size-6 place-items-center rounded-lg ${i < 2 ? "bg-ember text-on-accent" : "border-2 border-ghost"}`}>
              {i < 2 ? <Check className="size-4" strokeWidth={3} /> : null}
            </span>
            <span className={`font-semibold ${i < 2 ? "text-faint line-through" : ""}`}>{h}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-line bg-panel p-5 shadow-panel">
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`h-10 rounded-control ${i < 5 ? "bg-accent/80" : i === 5 ? "border-2 border-accent bg-raised" : "bg-raised"}`} />
        ))}
      </div>
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-gold/15 px-3 py-1 text-sm font-bold text-gold">
        <Flame className="size-4" strokeWidth={2} />
        {t("demoStreak")}
      </span>
    </div>
  );
}

/** Three short screens: goal → habits → day. */
export function WelcomeSlides() {
  const t = useTranslations("onboarding");
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index] ?? "goal";
  const last = index === SLIDES.length - 1;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid min-h-96 content-start">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-6"
            aria-live="polite"
          >
            <h1 className="font-display text-title font-semibold tracking-tight text-balance sm:text-hero">{t(`slide_${slide}_title`)}</h1>
            <p className="max-w-md text-lg text-muted">{t(`slide_${slide}_body`)}</p>
            <Illustration slide={slide} />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-2" role="tablist" aria-label={t("slides")}>
          {SLIDES.map((s, i) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={t(`slide_${s}_title`)}
              onClick={() => {
                setIndex(i);
              }}
              className="grid size-6 place-items-center"
            >
              <span className={`h-2 rounded-full transition-[width,background-color] duration-300 ${i === index ? "w-6 bg-accent" : "w-2 bg-ghost"}`} />
            </button>
          ))}
        </div>
        {last ? (
          <Link href="/onboarding/profile" className={buttonClass({ variant: "primary", size: "lg" })}>
            {t("start")}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIndex(index + 1);
            }}
            className={buttonClass({ variant: "primary", size: "lg" })}
          >
            {t("next")}
          </button>
        )}
      </div>
    </div>
  );
}
