"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import { openQuickAdd } from "./app-frame";

/** Any "add something" call to action opens the same quick-add dialog. */
export function QuickAddButton({ children, variant = "primary" }: { children: ReactNode; variant?: ButtonVariant }) {
  return (
    <button type="button" onClick={openQuickAdd} className={buttonClass({ variant })}>
      <Plus className="size-4.5" strokeWidth={2.25} />
      {children}
    </button>
  );
}
