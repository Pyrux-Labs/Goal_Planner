import type { ReactNode } from "react";

/** Form-level message announced to screen readers. */
export function FormAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "ok" }) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-control border px-3 py-2.5 text-sm ${
        tone === "error" ? "border-danger/40 bg-danger/10 text-danger" : "border-sage/40 bg-sage/10 text-sage"
      }`}
    >
      {children}
    </p>
  );
}
