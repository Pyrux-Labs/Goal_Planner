"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { CONTROL } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { createFirstHabits } from "@/lib/onboarding-actions";

/** Step 4: one to three daily habits, with ideas that fit the goal. */
export function HabitsStep({ goalId, ideas }: { goalId: string | null; ideas: readonly string[] }) {
  const t = useTranslations("onboarding");
  const te = useTranslations("errors");
  const [state, action] = useActionState(createFirstHabits, {} satisfies FormState);
  const [habits, setHabits] = useState<string[]>([""]);
  const filled = habits.filter((h) => h.trim()).length;

  function addIdea(idea: string) {
    const empty = habits.findIndex((h) => !h.trim());
    if (habits.includes(idea)) return;
    if (empty >= 0) setHabits(habits.map((h, i) => (i === empty ? idea : h)));
    else if (habits.length < 3) setHabits([...habits, idea]);
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      {goalId ? <input type="hidden" name="goal_id" value={goalId} /> : null}
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-muted">{t("ideas")}</span>
        <div className="flex flex-wrap gap-2">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={habits.includes(idea) || (filled >= 3 && habits.every((h) => h.trim()))}
              onClick={() => {
                addIdea(idea);
              }}
              className="flex items-center gap-1.5 rounded-full border border-line bg-raised py-1.5 pr-3.5 pl-2.5 text-sm font-semibold transition-colors hover:border-accent disabled:opacity-40"
            >
              <Plus className="size-4 text-accent-text" strokeWidth={2.25} />
              {idea}
            </button>
          ))}
        </div>
      </div>
      <ol className="flex flex-col gap-3">
        {habits.map((h, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-raised text-sm font-bold text-muted">{i + 1}</span>
            <label className="min-w-0 grow">
              <span className="sr-only">{t("habitLabel", { n: i + 1 })}</span>
              <input
                name="habit"
                value={h}
                maxLength={200}
                onChange={(e) => {
                  setHabits(habits.map((x, j) => (j === i ? e.target.value : x)));
                }}
                placeholder={t("habitPlaceholder")}
                className={`${CONTROL} h-12`}
              />
            </label>
            {habits.length > 1 ? (
              <button
                type="button"
                aria-label={t("removeHabit")}
                onClick={() => {
                  setHabits(habits.filter((_, j) => j !== i));
                }}
                className="grid size-11 shrink-0 place-items-center rounded-full text-faint hover:bg-raised hover:text-text"
              >
                <X className="size-4.5" strokeWidth={2} />
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      {habits.length < 3 ? (
        <button
          type="button"
          onClick={() => {
            setHabits([...habits, ""]);
          }}
          className={buttonClass({ variant: "secondary", className: "self-start" })}
        >
          <Plus className="size-4" strokeWidth={2.25} />
          {t("addHabit")}
        </button>
      ) : null}
      <p className="text-sm text-faint">{t("habitsNote")}</p>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Link href="/onboarding/done" className={buttonClass({ variant: "ghost", size: "lg" })}>
          {t("skip")}
        </Link>
        <SubmitButton size="lg">{t("habitsSubmit", { count: filled })}</SubmitButton>
      </div>
    </form>
  );
}
