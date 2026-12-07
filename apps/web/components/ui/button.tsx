import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control font-semibold transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-55";

const VARIANTS: Record<ButtonVariant, string> = {
  // The ember gradient is reserved for the one primary action of a screen.
  primary: "bg-ember text-on-accent shadow-panel hover:brightness-110",
  secondary: "border border-line bg-raised text-text hover:border-ghost hover:bg-overlay",
  ghost: "text-muted hover:bg-raised hover:text-text",
  danger: "border border-danger/50 text-danger hover:bg-danger hover:text-bg",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-13 px-6 text-base",
  icon: "size-11",
};

/** Classes for anything that looks like a button (links included). */
export function buttonClass({
  variant = "secondary",
  size = "md",
  className = "",
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass({ ...(variant ? { variant } : {}), ...(size ? { size } : {}), className: className ?? "" })}
      {...props}
    />
  );
}
