import type { Temporal } from "@gp/core";
import { locale } from "./i18n";

const tag = locale === "en" ? "en-US" : "es-AR";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Diciembre 2026". */
export const monthTitle = (month: Temporal.PlainYearMonth): string =>
  cap(month.toPlainDate({ day: 1 }).toLocaleString(tag, { month: "long", year: "numeric" }));

/** Weekday name for an ISO weekday (1 = Monday). 2024-01-01 was a Monday. */
export function weekdayName(weekday: number, width: "long" | "narrow"): string {
  const d = new Date(Date.UTC(2024, 0, weekday));
  return cap(d.toLocaleDateString(tag, { weekday: width, timeZone: "UTC" }));
}

/** "Viernes, 4 de diciembre": only the first letter goes up (CSS capitalize would do every word). */
export const dayTitle = (date: Temporal.PlainDate): string =>
  cap(date.toLocaleString(tag, { weekday: "long", day: "numeric", month: "long" }));
