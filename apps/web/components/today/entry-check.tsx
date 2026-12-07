"use client";

import { Check } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { Toast } from "@/components/ui/toast";
import { setEntry } from "@/lib/item-actions";
import { enqueue, isNetworkError } from "@/lib/offline-queue";

interface EntryCheckProps {
  itemId: string;
  occurrence: string;
  title: string;
  done: boolean;
}

/**
 * Optimistic checkbox. Each click sends the explicit next state (never a
 * toggle), so two fast clicks end as "undone" on the server too. On failure
 * the optimistic state rolls back by itself and a toast says so.
 */
export function EntryCheck({ itemId, occurrence, title, done }: EntryCheckProps) {
  const t = useTranslations("today");
  // Offline changes stay here until the queue syncs and the server props catch up.
  const [local, setLocal] = useState<boolean | null>(null);
  const [checked, setChecked] = useOptimistic(local ?? done);
  const [, startTransition] = useTransition();
  const [toast, setToast] = useState<"failed" | "offline" | null>(null);

  async function queue(next: boolean) {
    setLocal(next);
    await enqueue({ kind: "entry", itemId, occurrence, done: next });
    setToast("offline");
  }

  function toggle() {
    const next = !checked;
    setToast(null);
    if (!navigator.onLine) {
      void queue(next);
      return;
    }
    startTransition(async () => {
      setChecked(next);
      try {
        const result = await setEntry(itemId, occurrence, next);
        if (result.ok) setLocal(null);
        else setToast("failed");
      } catch (error) {
        if (isNetworkError(error)) await queue(next);
        else setToast("failed");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={checked ? t("markUndone", { title }) : t("markDone", { title })}
        onClick={toggle}
        className="group/check -m-2 flex size-11 shrink-0 items-center justify-center rounded-control"
      >
        <span
          className={`flex size-6 items-center justify-center rounded-lg transition-[background-color,border-color] duration-200 ${
            checked ? "bg-ember text-on-accent" : "border-2 border-ghost group-hover/check:border-accent"
          }`}
        >
          {checked ? (
            <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", bounce: 0.5, duration: 0.35 }}>
              <Check className="size-4" strokeWidth={3} />
            </motion.span>
          ) : null}
        </span>
      </button>
      <Toast
        message={toast === "failed" ? t("saveFailed") : toast === "offline" ? t("savedOffline") : null}
        onClose={() => {
          setToast(null);
        }}
      />
    </>
  );
}
