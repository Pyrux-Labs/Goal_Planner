import type { Rate } from "@gp/core";

interface YearHeatmapProps {
  /** Consecutive days, oldest first, starting on the first day of a week. */
  daily: readonly (Rate & { date: string })[];
  label: string;
}

const LEVEL = ["bg-raised", "bg-accent/25", "bg-accent/50", "bg-accent/75", "bg-accent"] as const;

function level(d: Rate): (typeof LEVEL)[number] {
  if (d.due === 0) return LEVEL[0];
  if (d.completion === 0) return "bg-raised";
  if (d.completion < 0.34) return LEVEL[1];
  if (d.completion < 0.67) return LEVEL[2];
  if (d.completion < 1) return LEVEL[3];
  return LEVEL[4];
}

/** GitHub-style year: one column per week, darker = more done. */
export function YearHeatmap({ daily, label }: YearHeatmapProps) {
  return (
    // row-reverse makes the scroll start at the most recent weeks.
    // Focusable so keyboard users can scroll it on narrow screens.
    <div role="img" aria-label={label} tabIndex={0} className="flex flex-row-reverse overflow-x-auto rounded-md pb-1">
      <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
        {daily.map((d) => (
          <span key={d.date} title={`${d.date}: ${String(d.completed)}/${String(d.due)}`} className={`size-2.5 rounded-[3px] ${level(d)}`} />
        ))}
      </div>
    </div>
  );
}
