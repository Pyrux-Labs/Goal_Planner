import type { ReactNode } from "react";

const WIDTHS = {
  // App screens use the whole desktop; forms and reading stay narrower.
  wide: "max-w-7xl",
  medium: "max-w-4xl",
  narrow: "max-w-2xl",
} as const;

/** The <main> of an app screen: full width on desktop, room for the tab bar on phones. */
export function PageShell({
  children,
  width = "wide",
  className = "",
}: {
  children: ReactNode;
  width?: keyof typeof WIDTHS;
  className?: string;
}) {
  return (
    <main
      id="main"
      className={`mx-auto flex w-full flex-col gap-6 px-4 pt-5 pb-36 sm:px-6 md:px-10 md:pt-9 md:pb-16 ${WIDTHS[width]} ${className}`}
    >
      {children}
    </main>
  );
}

/** Screen title (display face), an optional line under it, actions on the right. */
export function PageHeader({
  title,
  subtitle,
  actions,
  titleClassName = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  titleClassName?: string;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className={`font-display text-title font-semibold tracking-tight text-balance md:text-hero ${titleClassName}`}>{title}</h1>
        {subtitle ? <p className="text-base text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
