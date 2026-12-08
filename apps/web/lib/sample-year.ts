import type { GalaxyDay } from "@/components/stats/year-galaxy";
import { yearDates } from "@/components/stats/year-galaxy";

/** A made-up year that is filling up: steady, with the odd miss. Deterministic, so server and client agree. */
export function sampleYear(year: number, today: string, missRate = 0.18): Map<string, GalaxyDay> {
  const days = new Map<string, GalaxyDay>();
  let seed = 7;
  for (const date of yearDates(year)) {
    if (date > today) break;
    seed = (seed * 9301 + 49297) % 233280;
    const completion = seed / 233280 > missRate ? 1 : 0.5;
    days.set(date, { date, due: 2, completed: completion * 2, completion });
  }
  return days;
}
