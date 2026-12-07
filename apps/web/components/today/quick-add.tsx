"use client";

import { fromRrule } from "@gp/core";
import type { quickAddDraft } from "@gp/core/quick-add";
import { CalendarDays, CheckSquare, Clock, Repeat2, Sparkles, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { DIALOG, DIALOG_PANEL } from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-alert";
import { GoalIcon } from "@/components/ui/goal-icon";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonClass } from "@/components/ui/button";
import type { FormState } from "@/lib/auth-errors";
import { saveItem } from "@/lib/item-actions";

type Draft = ReturnType<typeof quickAddDraft>;
type DraftFn = (input: string, locale: "es" | "en", today: string) => Draft;
type Kind = Draft["kind"];

export interface QuickAddGoal {
  id: string;
  title: string;
  color: string | null;
  icon: string;
}

interface QuickAddProps {
  today: string;
  locale: "es" | "en";
  goals: readonly QuickAddGoal[];
}

const KINDS: readonly Kind[] = ["task", "habit", "event"];
const chip =
  "relative flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-3.5 text-sm font-semibold text-text transition-colors focus-within:border-accent hover:border-ghost";

/**
 * One box, one title. Whatever the parser understands (kind, day, time,
 * repetition) shows up as editable chips under it; the rest is the title.
 * Opened from the sidebar, the floating button, ⌘K or the "gp:quick-add" event.
 */
export function QuickAdd({ today, locale, goals }: QuickAddProps) {
  const t = useTranslations("quickAdd");
  const ti = useTranslations("items");
  const te = useTranslations("errors");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [parse, setParse] = useState<DraftFn | null>(null);
  const [edits, setEdits] = useState<{ kind?: Kind; date?: string; time?: string; goalId?: string }>({});

  const shownDay = pathname === "/" ? params.get("d") : null;
  const baseDay = shownDay && /^\d{4}-\d{2}-\d{2}$/.test(shownDay) ? shownDay : today;
  const draft = parse && text.trim() ? parse(text, locale, baseDay) : null;
  const kind = edits.kind ?? draft?.kind ?? "task";
  const title = draft?.title ?? text.trim();
  const day = edits.date ?? draft?.date ?? baseDay;
  const time = edits.time ?? draft?.time ?? "";
  const rrule = draft?.rrule ?? null;
  const repeat = fromRrule(rrule);
  const goalId = edits.goalId ?? "";
  const goal = goals.find((g) => g.id === goalId) ?? null;

  function loadParser() {
    if (parse) return;
    void import("@gp/core/quick-add").then((m) => {
      setParse(() => m.quickAddDraft);
    });
  }

  function show() {
    loadParser();
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function reset() {
    setText("");
    setEdits({});
  }

  // Subscribes to the app-wide "open quick add" event (sidebar, FAB, ⌘K).
  useEffect(() => {
    const open = () => {
      show();
    };
    window.addEventListener("gp:quick-add", open);
    return () => {
      window.removeEventListener("gp:quick-add", open);
    };
  });

  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await saveItem(prev, fd);
    if (result.ok) {
      dialogRef.current?.close();
      reset();
      if (pathname === "/") router.push(`/?d=${day}` as Route);
      else router.refresh();
    }
    return result;
  }, {});

  const moreHref = `/items/new?${new URLSearchParams({
    kind,
    title,
    date: day,
    ...(time ? { time } : {}),
    ...(rrule ? { rrule } : {}),
    ...(goalId ? { goal: goalId } : {}),
  }).toString()}` as Route;

  const repeatLabel =
    repeat.kind === "none"
      ? null
      : repeat.kind === "custom"
        ? repeat.rrule
        : `${ti(`repeat_${repeat.kind}`)}${repeat.kind === "weekly" && repeat.days.length > 0 ? ` · ${repeat.days.join(" ")}` : ""}${
            repeat.count ? ` · ×${String(repeat.count)}` : ""
          }`;

  return (
    <dialog ref={dialogRef} aria-labelledby="quick-add-title" onClose={reset} className={`${DIALOG} sm:mt-[12vh] sm:max-w-2xl`}>
      <button id="quick-add-open" type="button" hidden onClick={show} />
      <div className={DIALOG_PANEL}>
        <span aria-hidden="true" className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-ghost sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="quick-add-title" className="font-display text-lg font-semibold tracking-tight">
            {t("sheet")}
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t("close")}
            className="grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text"
          >
            <X className="size-5" strokeWidth={1.75} />
          </button>
        </div>

        <form action={action} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="sr-only">{t("hint")}</span>
            <input
              name="quick"
              autoFocus
              autoComplete="off"
              enterKeyHint="done"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setEdits((x) => ({ ...(x.goalId ? { goalId: x.goalId } : {}) }));
              }}
              placeholder={t("placeholder")}
              aria-invalid={state.fields?.title ? true : undefined}
              className="h-15 w-full rounded-panel border-2 border-accent/70 bg-bg px-4 text-lg font-semibold text-text outline-none transition-colors focus:border-accent"
            />
          </label>
          <p className="-mt-2 flex items-center gap-2 text-sm text-faint">
            <Sparkles className="size-4 shrink-0 text-accent-text" strokeWidth={1.75} />
            {t("examples")}
          </p>

          {/* What will be created: kind, title, and the understood details as editable chips. */}
          <fieldset className="flex flex-col gap-3 rounded-panel border border-line bg-bg/60 p-4">
            <legend className="sr-only">{ti("details")}</legend>
            <div role="radiogroup" aria-label={t("kind")} className="flex w-fit rounded-full border border-line bg-raised p-1">
              {KINDS.map((k) => (
                <label
                  key={k}
                  className="cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-bold text-muted transition-colors has-checked:bg-text has-checked:text-bg"
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => {
                      setEdits((x) => ({ ...x, kind: k }));
                    }}
                    className="sr-only"
                  />
                  {ti(k)}
                </label>
              ))}
            </div>

            <p className={`min-h-7 text-lg font-bold break-words ${title ? "text-text" : "text-faint"}`}>
              {title || t("titlePending")}
            </p>

            <div className="flex flex-wrap gap-2">
              <label className={chip}>
                <CalendarDays className="size-4 text-accent-text" strokeWidth={1.75} />
                <span className="sr-only">{t("when")}</span>
                <input
                  type="date"
                  name="date"
                  value={day}
                  required
                  onChange={(e) => {
                    setEdits((x) => ({ ...x, date: e.target.value }));
                  }}
                  className="tabular bg-transparent text-sm font-semibold outline-none"
                />
              </label>
              <label className={chip}>
                <Clock className="size-4 text-accent-text" strokeWidth={1.75} />
                <span className="sr-only">{ti("time")}</span>
                <input
                  type="time"
                  name="time"
                  value={time}
                  onChange={(e) => {
                    setEdits((x) => ({ ...x, time: e.target.value }));
                  }}
                  className="tabular bg-transparent text-sm font-semibold outline-none"
                />
              </label>
              {repeatLabel ? (
                <span className={chip}>
                  <Repeat2 className="size-4 text-accent-text" strokeWidth={1.75} />
                  <span className="sr-only">{t("repeat")}: </span>
                  {repeatLabel}
                </span>
              ) : null}
              {goals.length > 0 ? (
                <label className={chip}>
                  {goal ? <GoalIcon icon={goal.icon} color={goal.color} size="xs" /> : <CheckSquare className="size-4 text-faint" strokeWidth={1.75} />}
                  <span className="sr-only">{ti("goal")}</span>
                  <select
                    name="goal_id"
                    value={goalId}
                    onChange={(e) => {
                      setEdits((x) => ({ ...x, goalId: e.target.value }));
                    }}
                    className="max-w-48 truncate bg-transparent text-sm font-semibold outline-none"
                  >
                    <option value="">{ti("noGoal")}</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          </fieldset>

          <FormAlert>{state.error ? te(state.error) : state.fields?.title ? t("titleRequired") : null}</FormAlert>

          <input type="hidden" name="title" value={title} />
          <input type="hidden" name="duration" value={String(draft?.durationMinutes && time ? draft.durationMinutes : 60)} />
          <input type="hidden" name="repeat" value={rrule ? "custom" : "none"} />
          <input type="hidden" name="rrule" value={rrule ?? ""} />
          <input type="hidden" name="stay" value="1" />

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href={moreHref}
              onClick={() => dialogRef.current?.close()}
              className={buttonClass({ variant: "ghost", className: "justify-center sm:justify-start" })}
            >
              {t("more")}
            </Link>
            <SubmitButton size="lg" className="sm:min-w-48">
              {t(`create_${kind}`)}
            </SubmitButton>
          </div>
        </form>
      </div>
    </dialog>
  );
}
