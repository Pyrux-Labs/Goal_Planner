"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { Toast } from "@/components/ui/toast";
import { logValue } from "@/lib/item-actions";

interface ValueEntryProps {
  itemId: string;
  occurrence: string;
  title: string;
  value: number | null;
  unit: string | null;
}

/** Shows a measurable habit's value; tapping it opens an inline input. */
export function ValueEntry({ itemId, occurrence, title, value, unit }: ValueEntryProps) {
  const t = useTranslations("today");
  const format = useFormatter();
  const [shown, setShown] = useOptimistic(value);
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();
  const inputId = `value-${itemId}-${occurrence}`;

  function submit(fd: FormData) {
    const raw = String(fd.get("value") ?? "").trim().replace(",", ".");
    const next = raw === "" ? null : Number(raw);
    if (next !== null && !Number.isFinite(next)) return;
    setEditing(false);
    setFailed(false);
    startTransition(async () => {
      setShown(next);
      const result = await logValue(itemId, occurrence, next);
      if (!result.ok) setFailed(true);
    });
  }

  if (editing) {
    return (
      <form action={submit} className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          {t("logValue", { title })}
        </label>
        <input
          id={inputId}
          name="value"
          inputMode="decimal"
          autoFocus
          defaultValue={shown === null ? "" : String(shown)}
          className="h-9 w-20 rounded-lg border border-line bg-raised px-2 text-right font-mono text-sm text-text"
        />
        <button type="submit" className="h-9 rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent">
          {t("save")}
        </button>
      </form>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setEditing(true);
        }}
        aria-label={t("logValue", { title })}
        className="flex h-11 min-w-11 items-center justify-end rounded-lg px-1 font-mono text-[13px] font-medium text-gold"
      >
        {shown === null ? "—" : `${format.number(shown, { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`}
      </button>
      <Toast
        message={failed ? t("saveFailed") : null}
        onClose={() => {
          setFailed(false);
        }}
      />
    </>
  );
}
