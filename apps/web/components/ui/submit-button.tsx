"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

interface SubmitButtonProps {
  children: ReactNode;
  variant?: "primary" | "danger" | "ghost";
}

const VARIANTS = {
  primary: "bg-accent text-on-accent hover:bg-accent-strong",
  danger: "border border-accent text-accent-text hover:bg-accent hover:text-on-accent",
  ghost: "border border-line text-text hover:bg-raised",
} as const;

/** Submit button that disables itself while its form action is pending. */
export function SubmitButton({ children, variant = "primary" }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className={`h-11 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${VARIANTS[variant]}`}
    >
      {children}
    </button>
  );
}
