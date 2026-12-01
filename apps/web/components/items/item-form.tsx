"use client";

import { WEEKDAYS, type Repeat, type Weekday } from "@gp/core";
import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { deleteItem, saveItem } from "@/lib/item-actions";

interface ItemFormInitial {
  id: string | null;
  occurrence: string | null;
  kind: "task" | "habit" | "event";
  title: string;
  date: string;
  time: string;
  durationMinutes: number;
  location: string;
  notes: string;
  goalId: string;
  repeat: Repeat;
  measure: "check" | "value";
  unit: string;
  dailyTarget: string;
  targetOp: "gte" | "lte";
  visibility: "private" | "friends" | "members";
  reminder: string;
}

interface ItemFormProps {
  initial: ItemFormInitial;
  goals: readonly { id: string; title: string }[];
  weekdayLabels: Record<Weekday, string>;
  recurring: boolean;
  cancelHref: Route;
}

const label = "text-sm font-medium text-text";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl bg-surface p-5">
      <legend className="float-left mb-1 text-lg font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function ScopeChoice({ name, legend, defaultValue }: { name: string; legend: string; defaultValue: string }) {
  const t = useTranslations("items");
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={`${label} mb-2`}>{legend}</legend>
      {(["this", "following", "all"] as const).map((s) => (
        <label key={s} className="flex min-h-11 items-center gap-3 rounded-xl bg-raised px-3">
          <input type="radio" name={name} value={s} defaultChecked={s === defaultValue} className="size-4 accent-accent" />
          {t(`scope_${s}`)}
        </label>
      ))}
    </fieldset>
  );
}

export function ItemForm({ initial, goals, weekdayLabels, recurring, cancelHref }: ItemFormProps) {
  const t = useTranslations("items");
  const te = useTranslations("errors");
  const [state, action] = useActionState(saveItem, {} satisfies FormState);
  const [kind, setKind] = useState(initial.kind);
  const [allDay, setAllDay] = useState(initial.time === "");
  const [repeatKind, setRepeatKind] = useState<Repeat["kind"]>(initial.repeat.kind);
  const [measure, setMeasure] = useState(initial.measure);
  const err = (key: string) => {
    const e = state.fields?.[key];
    return e ? te(e) : undefined;
  };
  const r = initial.repeat;
  const interval = r.kind === "none" || r.kind === "custom" ? 1 : r.interval;
  const count = r.kind === "none" || r.kind === "custom" ? null : r.count;

  return (
    <form action={action} className="flex flex-col gap-4">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {initial.occurrence ? <input type="hidden" name="occurrence" value={initial.occurrence} /> : null}
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>

      <Group title={t("details")}>
        <fieldset className="flex flex-col gap-2">
          <legend className={`${label} mb-2`}>{t("kind")}</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1">
            {(["task", "habit", "event"] as const).map((k) => (
              <label
                key={k}
                className="flex h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-muted has-checked:bg-overlay has-checked:text-text has-focus-visible:outline-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                  }}
                  className="sr-only"
                />
                {t(k)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field name="title" label={t("title")} defaultValue={initial.title} required maxLength={200} error={err("title")} />
        {kind === "habit" ? (
          <>
            <SelectField
              name="measure"
              label={t("measure")}
              value={measure}
              onChange={(e) => {
                setMeasure(e.target.value === "value" ? "value" : "check");
              }}
            >
              <option value="check">{t("measure_check")}</option>
              <option value="value">{t("measure_value")}</option>
            </SelectField>
            {measure === "value" ? (
              <div className="grid grid-cols-[1fr_1fr] gap-3">
                <SelectField name="target_op" label={t("target")} defaultValue={initial.targetOp}>
                  <option value="gte">{t("target_gte")}</option>
                  <option value="lte">{t("target_lte")}</option>
                </SelectField>
                <Field name="daily_target" label={t("targetValue")} inputMode="decimal" defaultValue={initial.dailyTarget} error={err("daily_target")} />
                <Field name="unit" label={t("unit")} defaultValue={initial.unit} maxLength={20} placeholder="kg" />
              </div>
            ) : null}
          </>
        ) : null}
        <SelectField name="goal_id" label={t("goal")} defaultValue={initial.goalId}>
          <option value="">{t("noGoal")}</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </SelectField>
        <SelectField name="visibility" label={t("visibility")} defaultValue={initial.visibility}>
          <option value="private">{t("visibility_private")}</option>
          <option value="friends">{t("visibility_friends")}</option>
          <option value="members">{t("visibility_members")}</option>
        </SelectField>
      </Group>

      <Group title={t("schedule")}>
        {recurring ? <p className="text-sm text-muted">{t("recurringNote")}</p> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field name="date" type="date" label={t("date")} defaultValue={initial.date} required error={err("date")} />
          {allDay ? null : (
            <Field name="time" type="time" label={t("time")} defaultValue={initial.time || "09:00"} required error={err("time")} />
          )}
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="all_day"
            checked={allDay}
            onChange={(e) => {
              setAllDay(e.target.checked);
            }}
            className="size-5 accent-accent"
          />
          {t("allDay")}
        </label>
        {allDay ? null : (
          <>
            <Field
              name="duration"
              type="number"
              min={0}
              max={1440}
              step={5}
              label={t("duration")}
              defaultValue={String(initial.durationMinutes || 60)}
              error={err("duration")}
            />
            <SelectField name="reminder" label={t("reminder")} defaultValue={initial.reminder}>
              <option value="">{t("reminder_none")}</option>
              {["0", "10", "60", "1440"].map((m) => (
                <option key={m} value={m}>
                  {t(`reminder_${m}`)}
                </option>
              ))}
            </SelectField>
          </>
        )}

        <SelectField
          name="repeat"
          label={t("repeat")}
          value={repeatKind}
          onChange={(e) => {
            const v = e.target.value;
            setRepeatKind(v === "daily" || v === "weekly" || v === "monthly" || v === "yearly" || v === "custom" ? v : "none");
          }}
        >
          {(["none", "daily", "weekly", "monthly", "yearly", "custom"] as const).map((k) => (
            <option key={k} value={k}>
              {t(`repeat_${k}`)}
            </option>
          ))}
        </SelectField>
        {repeatKind === "daily" || repeatKind === "weekly" || repeatKind === "monthly" || repeatKind === "yearly" ? (
          <>
            <div className="flex items-end gap-3">
              <Field name="interval" type="number" min={1} max={99} label={t("every")} defaultValue={String(interval)} className="w-24" />
              <span className="pb-3 text-muted">{t(`unit_${repeatKind}`)}</span>
            </div>
            {repeatKind === "weekly" ? (
              <fieldset>
                <legend className={`${label} mb-2`}>{t("days")}</legend>
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAYS.map((d) => (
                    <label
                      key={d}
                      className="flex h-11 cursor-pointer items-center justify-center rounded-xl bg-raised text-sm font-semibold text-muted has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-accent"
                    >
                      <input
                        type="checkbox"
                        name="days"
                        value={d}
                        defaultChecked={r.kind === "weekly" && r.days.includes(d)}
                        className="sr-only"
                      />
                      {weekdayLabels[d]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <Field
              name="count"
              type="number"
              min={1}
              max={999}
              label={t("count")}
              hint={t("countHint")}
              defaultValue={count === null ? "" : String(count)}
              error={err("count")}
            />
          </>
        ) : null}
        {repeatKind === "custom" ? (
          <Field
            name="rrule"
            label={t("rrule")}
            hint={t("rruleHint")}
            defaultValue={r.kind === "custom" ? r.rrule : ""}
            className="font-mono"
            error={err("rrule")}
          />
        ) : null}
      </Group>

      <Group title={t("notes")}>
        <Field name="location" label={t("location")} defaultValue={initial.location} maxLength={500} />
        <label className="flex flex-col gap-1.5">
          <span className={label}>{t("notes")}</span>
          <textarea
            name="notes"
            rows={3}
            maxLength={5000}
            defaultValue={initial.notes}
            className="rounded-xl border border-line bg-raised px-3 py-2 text-base text-text"
          />
        </label>
      </Group>

      {recurring ? (
        <div className="rounded-2xl bg-surface p-5">
          <ScopeChoice name="scope" legend={t("scope")} defaultValue="this" />
        </div>
      ) : null}

      <div className="flex gap-2 [&>button]:grow">
        <Link href={cancelHref} className="flex h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:bg-raised">
          {t("cancel")}
        </Link>
        <SubmitButton>{t("save")}</SubmitButton>
      </div>
    </form>
  );
}

export function DeleteItemForm({
  id,
  occurrence,
  recurring,
  back,
}: {
  id: string;
  occurrence: string | null;
  recurring: boolean;
  back: string;
}) {
  const t = useTranslations("items");
  const te = useTranslations("errors");
  const [state, action] = useActionState(deleteItem, {} satisfies FormState);
  return (
    <form action={action} aria-labelledby="delete-item" className="flex flex-col gap-4 rounded-2xl bg-surface p-5">
      <h2 id="delete-item" className="text-lg font-semibold">
        {t("deleteTitle")}
      </h2>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {occurrence ? <input type="hidden" name="occurrence" value={occurrence} /> : null}
      {recurring ? <ScopeChoice name="scope" legend={t("deleteScope")} defaultValue="this" /> : null}
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <SubmitButton variant="danger">{t("deleteConfirm")}</SubmitButton>
    </form>
  );
}
