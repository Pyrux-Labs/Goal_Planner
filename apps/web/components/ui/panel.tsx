import type { HTMLAttributes, ReactNode } from "react";

interface PanelProps extends HTMLAttributes<HTMLElement> {
  as?: "section" | "div" | "article" | "aside";
  children: ReactNode;
  /** Padding preset; "none" for panels that lay out their own rows. */
  pad?: "none" | "sm" | "md";
}

const PAD = { none: "", sm: "p-4", md: "p-5 sm:p-6" } as const;

/** A surface on the night sky: one radius, one border, one shadow for every panel. */
export function Panel({ as: Tag = "section", pad = "md", className = "", children, ...props }: PanelProps) {
  return (
    <Tag className={`relative rounded-panel border border-line bg-panel shadow-panel ${PAD[pad]} ${className}`} {...props}>
      {children}
    </Tag>
  );
}

/** Panel heading row: title on the left, an optional action on the right. */
export function PanelHeader({ title, action, id }: { title: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 id={id} className="text-base font-bold text-text">
        {title}
      </h2>
      {action}
    </div>
  );
}

/** A titled panel section (settings, friends, sharing). */
export function PanelSection({ id, title, children, className = "" }: { id: string; title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Panel aria-labelledby={id} className={`flex flex-col gap-4 ${className}`}>
      <h2 id={id} className="text-base font-bold text-text">
        {title}
      </h2>
      {children}
    </Panel>
  );
}
