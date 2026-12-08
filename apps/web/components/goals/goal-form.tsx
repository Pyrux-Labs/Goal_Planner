"use client";

import { isGoalIcon, suggestIcon, type GoalIcon as GoalIconName } from "@gp/core";
import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { CONTROL, Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { GoalIcon } from "@/components/ui/goal-icon";
import { Panel } from "@/components/ui/panel";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { deleteGoal, saveGoal } from "@/lib/goal-actions";
import { GOAL_COLORS, goalBg } from "@/lib/goal-colors";
import { IconPicker } from "./icon-picker";

export interface GoalFormInitial {
  id: string | null;
  title: string;
  description: string;
  color: string;
  icon: string;
  startDate: string;
  endDate: string;
}

/** Color swatches as a radio group (name="color"). */
export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const t = useTranslations("goals");
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{t("color")}</legend>
      <div className="flex flex-wrap gap-2">
        {GOAL_COLORS.map((c) => (
          <label
            key={c}
            className="grid size-11 cursor-pointer place-items-center rounded-full border-2 border-transparent transition-colors has-checked:border-text has-focus-visible:outline-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="color"
              value={c}
              checked={value === c}
              onChange={() => {
                onChange(c);
              }}
              className="sr-only"
              aria-label={t(`color_${c}`)}
            />
            <span aria-hidden="true" className={`size-7 rounded-full ${goalBg(c)}`} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Goal editor. The icon follows the title's suggestion until the person
 * picks one; a live preview shows how the goal will look everywhere.
 */
export function GoalForm({ initial, next }: { initial: GoalFormInitial; next?: string }) {
  const t = useTranslations("goals");
  const ti = useTranslations("items");
  const te = useTranslations("errors");
  const [state, action] = useActionState(saveGoal, {} satisfies FormState);
  const [title, setTitle] = useState(initial.title);
  const [color, setColor] = useState(initial.color);
  const [picked, setPicked] = useState<GoalIconName | null>(initial.id && isGoalIcon(initial.icon) ? initial.icon : null);
  const suggested = suggestIcon(title);
  const icon = picked ?? suggested;
  const err = (key: string) => {
    const e = state.fields?.[key];
    return e ? te(e) : undefined;
  };

  return (
    <form action={action} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Panel className="flex flex-col gap-5">
        <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
        <Field
          name="title"
          label={t("name")}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
          placeholder={t("namePlaceholder")}
          required
          maxLength={200}
          error={err("title")}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{t("description")}</span>
          <textarea
            name="description"
            rows={3}
            maxLength={5000}
            defaultValue={initial.description}
            placeholder={t("descriptionPlaceholder")}
            className={`${CONTROL} h-auto py-2.5`}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field name="start_date" type="date" label={t("start")} defaultValue={initial.startDate} required error={err("start_date")} />
          <Field name="end_date" type="date" label={t("end")} defaultValue={initial.endDate} required error={err("end_date")} />
        </div>
        <ColorPicker value={color} onChange={setColor} />
        <IconPicker value={icon} suggested={suggested} color={color} onChange={setPicked} />
        <input type="hidden" name="icon" value={icon} />
      </Panel>

      <div className="flex flex-col gap-4 lg:sticky lg:top-8">
        <Panel aria-label={t("preview")} className="flex items-center gap-4">
          <GoalIcon icon={icon} color={color} size="lg" tone="solid" />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-display text-lg font-semibold">{title || t("namePlaceholder")}</span>
            <span className="text-sm text-muted">{t("previewHint")}</span>
          </span>
        </Panel>
        <div className="flex gap-2 [&>*]:grow">
          <Link href={(next ?? "/goals") as Route} className={buttonClass({ variant: "secondary" })}>
            {ti("cancel")}
          </Link>
          <SubmitButton>{t("save")}</SubmitButton>
        </div>
      </div>
    </form>
  );
}

export function DeleteGoalForm({ id }: { id: string }) {
  const t = useTranslations("goals");
  const te = useTranslations("errors");
  const [state, action] = useActionState(deleteGoal, {} satisfies FormState);
  return (
    <Panel as="div" className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="delete_items" className="size-5" />
          {t("deleteItems")}
        </label>
        <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
        <SubmitButton variant="danger" className="self-start">
          {t("delete")}
        </SubmitButton>
      </form>
    </Panel>
  );
}
