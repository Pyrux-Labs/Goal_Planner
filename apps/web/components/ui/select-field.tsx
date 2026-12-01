import type { ReactNode, SelectHTMLAttributes } from "react";

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}

/** Labelled select. A label element pointing at it (not wrapping it) keeps option text out of its name. */
export function SelectField({ name, label, hint, id, children, className, ...select }: SelectFieldProps) {
  const selectId = id ?? `select-${name}`;
  const hintId = hint ? `${selectId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-sm font-medium text-text">
        {label}
      </label>
      <select
        id={selectId}
        name={name}
        aria-describedby={hintId}
        className={`h-11 rounded-xl border border-line bg-raised px-3 text-base text-text ${className ?? ""}`}
        {...select}
      >
        {children}
      </select>
      {hint ? (
        <p id={hintId} className="text-xs text-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
