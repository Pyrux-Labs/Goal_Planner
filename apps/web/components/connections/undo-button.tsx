"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { undoConnectionAction } from "@/lib/connection-actions";

/** Undoes one change a connected app made. When it can't, it says why right there: leaving would close the history. */
export function UndoButton({ actionId, title }: { actionId: number; title: string }) {
  const t = useTranslations("connections");
  const te = useTranslations("errors");
  const [error, action, pending] = useActionState(undoConnectionAction, null);

  return (
    <form action={action} className="flex shrink-0 flex-col items-end gap-1">
      <input type="hidden" name="action_id" value={actionId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={t("undoLabel", { title })}
        className="h-9 rounded-control bg-raised px-3 text-sm font-semibold hover:bg-overlay disabled:opacity-60"
      >
        {t("undo")}
      </button>
      {error ? (
        <p role="alert" className="max-w-44 text-right text-xs text-accent-text">
          {te(error)}
        </p>
      ) : null}
    </form>
  );
}
