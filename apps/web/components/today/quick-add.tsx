"use client";

import { fromRrule } from "@gp/core";
import type { quickAddDraft } from "@gp/core/quick-add";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useActionState, useRef, useState } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/auth-errors";
import { saveItem } from "@/lib/item-actions";

type Draft = ReturnType<typeof quickAddDraft>;
type DraftFn = (input: string, locale: "es" | "en", today: string) => Draft;
type Kind = Draft["kind"];

interface QuickAddProps {
  date: string;
  locale: "es" | "en";
}

const input =
  "h-11 min-w-0 grow rounded-xl border border-line bg-bg px-3 text-[15px] font-semibold text-text placeholder:text-faint";

/** Bottom "type what you want" box: natural language → editable preview → create. */
export function QuickAdd({ date, locale }: QuickAddProps) {
  const t = useTranslations("quickAdd");
  const ti = useTranslations("items");
  const te = useTranslations("errors");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [parse, setParse] = useState<DraftFn | null>(null);
  const [edits, setEdits] = useState<{ kind?: Kind; title?: string; date?: string; time?: string }>({});

  const draft = parse && text.trim() ? parse(text, locale, date) : null;
  const kind = edits.kind ?? draft?.kind ?? "task";
  const title = edits.title ?? draft?.title ?? text.trim();
  const day = edits.date ?? draft?.date ?? date;
  const time = edits.time ?? draft?.time ?? "";
  const rrule = draft?.rrule ?? null;
  const repeat = fromRrule(rrule);

  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await saveItem(prev, fd);
    if (result.ok) {
      close();
      router.push(`/?d=${day}` as Route);
    }
    return result;
  }, {});

  function loadParser() {
    if (parse) return;
    void import("@gp/core/quick-add").then((m) => {
      setParse(() => m.quickAddDraft);
    });
  }

  function show() {
    loadParser();
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function close() {
    setOpen(false);
    setText("");
    setEdits({});
    dialogRef.current?.close();
  }

  const moreHref = `/items/new?${new URLSearchParams({
    kind,
    title,
    date: day,
    ...(time ? { time } : {}),
    ...(rrule ? { rrule } : {}),
  }).toString()}` as Route;

  const repeatLabel =
    repeat.kind === "none"
      ? t("none")
      : repeat.kind === "custom"
        ? repeat.rrule
        : `${ti(`repeat_${repeat.kind}`)}${repeat.kind === "weekly" && repeat.days.length > 0 ? ` · ${repeat.days.join(" ")}` : ""}${
            repeat.count ? ` · ×${String(repeat.count)}` : ""
          }`;

  return (
    <MotionConfig reducedMotion="user">
      <button
        id="quick-add-open"
        type="button"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={show}
        onFocus={loadParser}
        onPointerEnter={loadParser}
        className="flex h-12 w-full items-center gap-2.5 rounded-[14px] bg-raised px-3.5 text-left text-[15px] text-faint"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="text-muted">
          <path d="M9 4v10M4 9h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="sr-only">{t("open")}: </span>
        {t("placeholder")}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="quick-add-title"
        onClose={() => {
          setOpen(false);
        }}
        className="mx-auto mt-auto mb-0 w-full max-w-xl bg-transparent p-0 text-text backdrop:bg-bg/60 backdrop:backdrop-blur-sm sm:mb-auto"
      >
        <AnimatePresence>
          {open ? (
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="flex flex-col gap-4 rounded-t-[26px] bg-raised px-4 pt-2.5 pb-7 sm:rounded-[26px]"
            >
              <span aria-hidden="true" className="mx-auto h-[5px] w-9 rounded-full bg-ghost" />
              <div className="flex items-center justify-between">
                <h2 id="quick-add-title" className="text-lg font-semibold">
                  {t("sheet")}
                </h2>
                <button type="button" onClick={close} className="h-11 rounded-xl px-3 text-sm text-muted hover:text-text">
                  {t("close")}
                </button>
              </div>

              <form action={action} className="flex flex-col gap-4">
                <label className="flex flex-col gap-2">
                  <span className="text-[13px] text-muted">{t("hint")}</span>
                  <input
                    name="quick"
                    autoFocus
                    autoComplete="off"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setEdits({});
                    }}
                    placeholder={t("placeholder")}
                    className="h-14 rounded-[14px] bg-bg px-3.5 text-lg font-medium text-text ring-[1.5px] ring-accent outline-none placeholder:text-faint"
                  />
                </label>

                <FormAlert>{state.error ? te(state.error) : null}</FormAlert>

                <fieldset className="flex min-w-0 flex-col gap-1 rounded-2xl bg-surface p-2">
                  <legend className="sr-only">{ti("details")}</legend>
                  <label className="flex items-center gap-3 px-2">
                    <span className="w-24 shrink-0 text-[13px] text-muted">{t("kind")}</span>
                    <select
                      name="kind"
                      value={kind}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEdits((x) => ({ ...x, kind: v === "habit" || v === "event" ? v : "task" }));
                      }}
                      className={input}
                    >
                      <option value="task">{ti("task")}</option>
                      <option value="habit">{ti("habit")}</option>
                      <option value="event">{ti("event")}</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-3 px-2">
                    <span className="w-24 shrink-0 text-[13px] text-muted">{t("title")}</span>
                    <input
                      name="title"
                      value={title}
                      required
                      onChange={(e) => {
                        setEdits((x) => ({ ...x, title: e.target.value }));
                      }}
                      aria-invalid={state.fields?.title ? true : undefined}
                      className={input}
                    />
                  </label>
                  <div className="flex items-center gap-3 px-2">
                    <span id="qa-when" className="w-24 shrink-0 text-[13px] text-muted">
                      {t("when")}
                    </span>
                    <input
                      type="date"
                      name="date"
                      aria-labelledby="qa-when"
                      value={day}
                      required
                      onChange={(e) => {
                        setEdits((x) => ({ ...x, date: e.target.value }));
                      }}
                      className={`${input} font-mono text-sm font-medium`}
                    />
                    <input
                      type="time"
                      name="time"
                      aria-label={ti("time")}
                      value={time}
                      onChange={(e) => {
                        setEdits((x) => ({ ...x, time: e.target.value }));
                      }}
                      className={`${input} w-28 grow-0 font-mono text-sm font-medium`}
                    />
                  </div>
                  <p className="flex min-h-11 items-center gap-3 px-2">
                    <span className="w-24 shrink-0 text-[13px] text-muted">{t("repeat")}</span>
                    <span className="truncate text-[15px] font-semibold">{repeatLabel}</span>
                  </p>
                </fieldset>

                <input type="hidden" name="duration" value={String(draft?.durationMinutes && time ? draft.durationMinutes : 60)} />
                <input type="hidden" name="repeat" value={rrule ? "custom" : "none"} />
                <input type="hidden" name="rrule" value={rrule ?? ""} />
                <input type="hidden" name="stay" value="1" />

                <div className="flex gap-2.5">
                  <Link
                    href={moreHref}
                    className="flex h-[52px] items-center rounded-[14px] bg-overlay px-[18px] text-[15px] font-semibold"
                  >
                    {t("more")}
                  </Link>
                  <div className="grow [&>button]:h-[52px] [&>button]:w-full [&>button]:rounded-[14px] [&>button]:text-[15px]">
                    <SubmitButton>{t(`create_${kind}`)}</SubmitButton>
                  </div>
                </div>
              </form>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </dialog>
    </MotionConfig>
  );
}
