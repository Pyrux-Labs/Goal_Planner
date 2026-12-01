"use client";

import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { deleteGoal, saveGoal } from "@/lib/goal-actions";
import { GOAL_COLORS, goalBg } from "@/lib/goal-colors";

export interface GoalFormInitial {
  id: string | null;
  title: string;
  description: string;
  color: string;
  startDate: string;
  endDate: string;
  metricItemId: string;
  targetValue: string;
  direction: "increase" | "decrease";
}


export function GoalForm({
  initial,
  metrics,
}: {
  initial: GoalFormInitial;
  metrics: readonly { id: string; title: string; unit: string | null }[];
}) {
  const t = useTranslations("goals");
  const ti = useTranslations("items");
  const te = useTranslations("errors");
  const [state, action] = useActionState(saveGoal, {} satisfies FormState);
  const [metric, setMetric] = useState(initial.metricItemId);
  const err = (key: string) => {
    const e = state.fields?.[key];
    return e ? te(e) : undefined;
  };

  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Field name="title" label={t("name")} defaultValue={initial.title} required maxLength={200} error={err("title")} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t("description")}</span>
        <textarea
          name="description"
          rows={2}
          maxLength={5000}
          defaultValue={initial.description}
          className="rounded-xl border border-line bg-raised px-3 py-2 text-base text-text"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field name="start_date" type="date" label={t("start")} defaultValue={initial.startDate} required error={err("start_date")} />
        <Field name="end_date" type="date" label={t("end")} defaultValue={initial.endDate} required error={err("end_date")} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("color")}</legend>
        <div className="flex gap-2">
          {GOAL_COLORS.map((c) => (
            <label
              key={c}
              className="flex size-11 cursor-pointer items-center justify-center rounded-xl has-checked:ring-2 has-checked:ring-text has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input type="radio" name="color" value={c} defaultChecked={initial.color === c} className="sr-only" aria-label={c} />
              <span aria-hidden="true" className={`size-6 rounded-full ${goalBg(c)}`} />
            </label>
          ))}
        </div>
      </fieldset>
      <SelectField
        name="metric_item_id"
        label={t("metric")}
        hint={t("metricHint")}
        value={metric}
        onChange={(e) => {
          setMetric(e.target.value);
        }}
      >
        <option value="">{t("noMetric")}</option>
        {metrics.map((m) => (
          <option key={m.id} value={m.id}>
            {m.unit ? `${m.title} (${m.unit})` : m.title}
          </option>
        ))}
      </SelectField>
      {metric ? (
        <div className="grid grid-cols-2 gap-3">
          <SelectField name="direction" label={t("direction")} defaultValue={initial.direction}>
            <option value="decrease">{t("decrease")}</option>
            <option value="increase">{t("increase")}</option>
          </SelectField>
          <Field
            name="target_value"
            label={t("target")}
            inputMode="decimal"
            defaultValue={initial.targetValue}
            required
            error={err("target_value")}
          />
        </div>
      ) : null}
      <div className="flex gap-2 [&>button]:grow">
        <Link href={"/goals" as Route} className="flex h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:bg-raised">
          {ti("cancel")}
        </Link>
        <SubmitButton>{t("save")}</SubmitButton>
      </div>
    </form>
  );
}

export function DeleteGoalForm({ id }: { id: string }) {
  const t = useTranslations("goals");
  const te = useTranslations("errors");
  const [state, action] = useActionState(deleteGoal, {} satisfies FormState);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      <input type="hidden" name="id" value={id} />
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="delete_items" className="size-5 accent-accent" />
        {t("deleteItems")}
      </label>
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <SubmitButton variant="danger">{t("delete")}</SubmitButton>
    </form>
  );
}
