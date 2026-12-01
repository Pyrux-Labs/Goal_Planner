import type { ReactNode } from "react";

/** Form-level message announced to screen readers. */
export function FormAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "ok" }) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl px-3 py-2 text-sm ${tone === "error" ? "bg-raised text-accent-text" : "bg-raised text-sage"}`}
    >
      {children}
    </p>
  );
}
