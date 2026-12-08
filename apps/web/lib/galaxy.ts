/**
 * Geometry of the "year sky": the days of a year on a spiral that starts at
 * the center on January 1st and winds outwards ~3 turns to December 31st.
 * The angle grows with the square root of the index, so neighbouring days
 * sit at roughly the same distance along the whole spiral.
 */
export interface GalaxyPoint {
  index: number;
  x: number;
  y: number;
}

const TURNS = 3.25;
const INNER = 0.1; // radius where January 1st sits, as a share of the outer one

export function galaxyPoints(count: number, radius: number): GalaxyPoint[] {
  const points: GalaxyPoint[] = [];
  const maxAngle = TURNS * 2 * Math.PI;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : Math.sqrt(i / (count - 1));
    const angle = t * maxAngle - Math.PI / 2;
    const r = radius * (INNER + (1 - INNER) * t);
    points.push({ index: i, x: round(r * Math.cos(angle)), y: round(r * Math.sin(angle)) });
  }
  return points;
}

const round = (n: number) => Math.round(n * 100) / 100;

export type GalaxyLevel = "future" | "empty" | 0 | 1 | 2 | 3 | 4;

/** Brightness of a day: future, nothing due, or 0–4 by share done. */
export function galaxyLevel(day: { due: number; completion: number } | undefined, isFuture: boolean): GalaxyLevel {
  if (isFuture) return "future";
  if (!day || day.due === 0) return "empty";
  if (day.completion === 0) return 0;
  if (day.completion < 0.34) return 1;
  if (day.completion < 0.67) return 2;
  if (day.completion < 1) return 3;
  return 4;
}
