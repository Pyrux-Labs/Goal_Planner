import { galaxyLevel, galaxyPoints, type GalaxyLevel } from "@/lib/galaxy";

export interface GalaxyDay {
  date: string;
  due: number;
  completed: number;
  completion: number;
}

interface YearGalaxyProps {
  year: number;
  /** Rates by ISO date; days missing had nothing due. */
  days: ReadonlyMap<string, GalaxyDay>;
  today: string;
  label: string;
  /** Hover text per day (date + rate), already localized. */
  describe?: (date: string, day: GalaxyDay | undefined) => string;
  className?: string;
}

const R = 180;

const FILL: Record<Exclude<GalaxyLevel, "future" | "empty">, string> = {
  0: "fill-ghost",
  1: "fill-accent/35",
  2: "fill-accent/60",
  3: "fill-accent/85",
  4: "fill-accent",
};

function dot(level: GalaxyLevel): { r: number; className: string } {
  if (level === "future") return { r: 1.6, className: "fill-ghost/50" };
  if (level === "empty") return { r: 1.8, className: "fill-ghost" };
  return { r: level === 4 ? 3.6 : 2.4 + level * 0.25, className: FILL[level] };
}

/** ISO dates of a calendar year (Jan 1 → Dec 31). */
export function yearDates(year: number): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(year, 0, 1));
  while (d.getUTCFullYear() === year) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/**
 * The year as a night sky: every day a star on a spiral from January (center)
 * to December (edge). Days fully done glow ember; the future stays dim.
 */
export function YearGalaxy({ year, days, today, label, describe, className = "" }: YearGalaxyProps) {
  const dates = yearDates(year);
  const points = galaxyPoints(dates.length, R);
  return (
    <svg viewBox={`${String(-R - 8)} ${String(-R - 8)} ${String(2 * R + 16)} ${String(2 * R + 16)}`} role="img" aria-label={label} className={className}>
      <g>
        {points.map((p) => {
          const date = dates[p.index] ?? "";
          const day = days.get(date);
          const level = galaxyLevel(day, date > today);
          const { r, className: fill } = dot(level);
          return (
            <circle
              key={date}
              cx={p.x}
              cy={p.y}
              r={r}
              className={`${fill} ${level === 4 ? "drop-shadow-[0_0_3px_var(--color-accent)]" : ""}`}
            >
              {describe ? <title>{describe(date, day)}</title> : null}
            </circle>
          );
        })}
      </g>
      {(() => {
        const i = dates.indexOf(today);
        const p = i >= 0 ? points[i] : undefined;
        return p ? <circle cx={p.x} cy={p.y} r={7} className="fill-none stroke-text" strokeWidth={1.5} /> : null;
      })()}
    </svg>
  );
}
