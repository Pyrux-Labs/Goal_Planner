"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type ButtonSize } from "./button";

interface SubmitButtonProps {
  children: ReactNode;
  variant?: "primary" | "danger" | "ghost" | "secondary";
  size?: ButtonSize;
  className?: string;
  name?: string;
  value?: string;
}

/** Submit button that disables itself while its form action is pending. */
export function SubmitButton({ children, variant = "primary", size = "md", className = "", name, value }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      {...(name ? { name } : {})}
      {...(value ? { value } : {})}
      className={buttonClass({ variant, size, className })}
    >
      {children}
    </button>
  );
}
