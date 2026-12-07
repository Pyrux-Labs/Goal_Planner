"use client";

import { WEEKDAYS, type Repeat, type Weekday } from "@gp/core";
import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState, type ReactNode } from "react";
import { CalendarDays, Eye, StickyNote, Target } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { CONTROL, Field } from "@/components/ui/field";
import { GoalIcon } from "@/components/ui/goal-icon";
import { Panel } from "@/components/ui/panel";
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
  visibility: "private" | "friends" | "members";
  reminder: string;
}

interface ItemFormProps {
  initial: ItemFormInitial;
  goals: readonly { id: string; title: string; color: string | null; icon: string }[];
  weekdayLabels: Record<Weekday, string>;
  recurring: boolean;
  cancelHref: Route;
}

const label = "text-sm font-semibold text-text";

function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Panel as="div" className="min-w-0">
      <fieldset className="flex min-w-0 flex-col gap-4">
        <legend className="float-left mb-1 flex items-center gap-2 text-base font-bold">
          <span className="text-accent-text">{icon}</span>
          {title}
        </legend>
        {children}
      </fieldset>
    </Panel>
  );
}

function ScopeChoice({ name, legend, defaultValue }: { name: string; legend: string; defaultValue: string }) {
  const t = useTranslations("items");
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={`${label} mb-2`}>{legend}</legend>
      {(["this", "following", "all"] as const).map((s) => (
        <label key={s} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-line bg-raised px-3.5 text-sm font-semibold has-checked:border-accent">
          <input type="radio" name={name} value={s} defaultChecked={s === defaultValue} className="size-4" />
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
  const [goalId, setGoalId] = useState(initial.goalId);
  const err = (key: string) => {
    const e = state.fields?.[key];
    return e ? te(e) : undefined;
  };
  const r = initial.repeat;
  const interval = r.kind === "none" || r.kind === "custom" ? 1 : r.interval;
  const count = r.kind === "none" || r.kind === "custom" ? null : r.count;

  const ic = "size-4.5";
  return (
    <form action={action} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      {initial.occurrence ? <input type="hidden" name="occurrence" value={initial.occurrence} /> : null}

      <div className="flex min-w-0 flex-col gap-5">
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <Panel as="div" className="flex flex-col gap-4">
        <div role="radiogroup" aria-label={t("kind")} className="flex w-fit rounded-full border border-line bg-raised p-1">
          {(["task", "habit", "event"] as const).map((k) => (
            <label
              key={k}
              className="cursor-pointer rounded-full px-4 py-1.5 text-sm font-bold text-muted transition-colors has-checked:bg-text has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-accent"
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
        <Field
          name="title"
          label={<span className="sr-only">{t("title")}</span>}
          defaultValue={initial.title}
          placeholder={t("titlePlaceholder")}
          required
          maxLength={200}
          error={err("title")}
          className="h-14 font-display text-xl font-semibold"
        />
      </Panel>

      <Group title={t("schedule")} icon={<CalendarDays className={ic} strokeWidth={1.9} />}>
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
            className="size-5"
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
                      className="flex h-11 cursor-pointer items-center justify-center rounded-control border border-line bg-raised text-sm font-semibold text-muted first-letter:uppercase has-checked:border-transparent has-checked:bg-ember has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-accent"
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
            error={err("rrule")}
          />
        ) : null}
      </Group>

      <Group title={t("notes")} icon={<StickyNote className={ic} strokeWidth={1.9} />}>
        <Field name="location" label={t("location")} defaultValue={initial.location} maxLength={500} />
        <label className="flex flex-col gap-1.5">
          <span className={label}>{t("notes")}</span>
          <textarea name="notes" rows={3} maxLength={5000} defaultValue={initial.notes} className={`${CONTROL} h-auto py-2.5`} />
        </label>
      </Group>
      </div>

      <div className="flex flex-col gap-5 lg:sticky lg:top-8">
      <Group title={t("goal")} icon={<Target className={ic} strokeWidth={1.9} />}>
        <div role="radiogroup" aria-label={t("goal")} className="-mx-1 flex max-h-72 flex-col gap-1 overflow-y-auto px-1">
          {[{ id: "", title: t("noGoal"), color: null, icon: "" }, ...goals].map((g) => (
            <label
              key={g.id || "none"}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-transparent px-2.5 text-sm font-semibold transition-colors hover:bg-raised has-checked:border-accent/60 has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="goal_id"
                value={g.id}
                checked={goalId === g.id}
                onChange={() => {
                  setGoalId(g.id);
                }}
                className="sr-only"
              />
              {g.id ? <GoalIcon icon={g.icon} color={g.color} size="sm" /> : <span className="size-8 rounded-lg border-2 border-dashed border-ghost" />}
              <span className={`truncate ${g.id ? "" : "text-muted"}`}>{g.title}</span>
            </label>
          ))}
        </div>
      </Group>
      <Group title={t("visibility")} icon={<Eye className={ic} strokeWidth={1.9} />}>
        <SelectField name="visibility" label={<span className="sr-only">{t("visibility")}</span>} defaultValue={initial.visibility}>
          <option value="private">{t("visibility_private")}</option>
          <option value="friends">{t("visibility_friends")}</option>
          <option value="members">{t("visibility_members")}</option>
        </SelectField>
      </Group>
      {recurring ? (
        <Panel as="div">
          <ScopeChoice name="scope" legend={t("scope")} defaultValue="this" />
        </Panel>
      ) : null}

      <div className="flex gap-2 [&>*]:grow">
        <Link href={cancelHref} className={buttonClass({ variant: "secondary" })}>
          {t("cancel")}
        </Link>
        <SubmitButton>{t("save")}</SubmitButton>
      </div>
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
    <form action={action} aria-labelledby="delete-item" className="flex flex-col gap-4 rounded-panel border border-line bg-panel p-5 sm:p-6">
      <h2 id="delete-item" className="text-base font-bold">
        {t("deleteTitle")}
      </h2>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      {occurrence ? <input type="hidden" name="occurrence" value={occurrence} /> : null}
      {recurring ? <ScopeChoice name="scope" legend={t("deleteScope")} defaultValue="this" /> : null}
      <FormAlert>{state.error ? te(state.error) : null}</FormAlert>
      <SubmitButton variant="danger" className="self-start">
        {t("deleteConfirm")}
      </SubmitButton>
    </form>
  );
}
