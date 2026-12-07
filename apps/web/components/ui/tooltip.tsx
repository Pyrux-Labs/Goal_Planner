import type { ReactNode } from "react";

/**
 * Hover/focus label in its own container (CSS only, so it works in server
 * components). The trigger keeps its accessible name; the tip is decorative.
 */
export function Tooltip({
  label,
  children,
  side = "right",
  disabled = false,
}: {
  label: ReactNode;
  children: ReactNode;
  side?: "right" | "top";
  disabled?: boolean;
}) {
  if (disabled) return <>{children}</>;
  const position =
    side === "right"
      ? "left-full top-1/2 ml-3 -translate-y-1/2 -translate-x-1 group-hover/tip:translate-x-0 group-focus-within/tip:translate-x-0"
      : "bottom-full left-1/2 mb-2 -translate-x-1/2 translate-y-1 group-hover/tip:translate-y-0 group-focus-within/tip:translate-y-0";
  return (
    <span className="group/tip relative flex">
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-control border border-line bg-overlay px-2.5 py-1.5 text-xs font-semibold text-text opacity-0 shadow-pop transition-[opacity,transform] duration-150 ease-out group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 ${position}`}
      >
        {label}
      </span>
    </span>
  );
}
