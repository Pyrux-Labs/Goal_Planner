"use client";

import { suggestIcon, type GoalIcon as GoalIconName } from "@gp/core";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ColorPicker } from "@/components/goals/goal-form";
import { IconPicker } from "@/components/goals/icon-picker";
import { buttonClass } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { GoalIcon } from "@/components/ui/goal-icon";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { createFirstGoal } from "@/lib/onboarding-actions";

const EXAMPLES = ["example1", "example2", "example3"] as const;

/** Step 3: one goal for the year. The icon follows the title until picked. */
export function GoalStep() {
  const t = useTranslations("onboarding");
  const te = useTranslations("errors");
  const [state, action] = useActionState(createFirstGoal, {} satisfies FormState);
  const [title, setTitle] = useState("");
  const [color, setColor] = useState("accent");
  const [picked, setPicked] = useState<GoalIconName | null>(null);
  const suggested = suggestIcon(title);
  const icon = picked ?? suggested;

  return (
    <form action={action} className="flex flex-col gap-6">
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <div className="flex items-center gap-4">
        <GoalIcon icon={icon} color={color} size="lg" tone="solid" />
        <label className="flex min-w-0 grow flex-col gap-1.5">
          <span className="sr-only">{t("goalLabel")}</span>
          <input
            name="title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
            placeholder={t("goalPlaceholder")}
            required
            maxLength={200}
            autoFocus
            aria-invalid={state.fields?.title ? true : undefined}
            className="h-15 w-full rounded-panel border-2 border-line bg-bg/70 px-4 font-display text-xl font-semibold text-text outline-none transition-colors placeholder:font-sans placeholder:font-semibold focus:border-accent"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => {
              setTitle(t(e));
              setPicked(null);
            }}
            className="rounded-full border border-line bg-raised px-3.5 py-1.5 text-sm font-semibold text-muted transition-colors hover:border-accent hover:text-text"
          >
            {t(e)}
          </button>
        ))}
      </div>
      <ColorPicker value={color} onChange={setColor} />
      <IconPicker value={icon} suggested={suggested} color={color} onChange={setPicked} />
      <input type="hidden" name="icon" value={icon} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Link href="/onboarding/habits" className={buttonClass({ variant: "ghost", size: "lg" })}>
          {t("skip")}
        </Link>
        <SubmitButton size="lg">{t("goalSubmit")}</SubmitButton>
      </div>
    </form>
  );
}
