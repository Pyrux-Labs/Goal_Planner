"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { openQuickAdd } from "@/components/today/open-quick-add";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";

/** Any "add something" call to action opens the same quick-add dialog. */
export function QuickAddButton({ children, variant = "primary" }: { children: ReactNode; variant?: ButtonVariant }) {
  return (
    <button type="button" onClick={openQuickAdd} className={buttonClass({ variant })}>
      <Plus className="size-4.5" strokeWidth={2.25} />
      {children}
    </button>
  );
}
