/**
 * Repeat presets shown in the item form, to and from RFC 5545 RRULEs.
 * Anything the presets cannot express round-trips as "custom" (raw rule).
 */

export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type Repeat =
  | { kind: "none" }
  | { kind: "daily"; interval: number; count: number | null }
  | { kind: "weekly"; interval: number; days: Weekday[]; count: number | null }
  | { kind: "monthly"; interval: number; count: number | null }
  | { kind: "yearly"; interval: number; count: number | null }
  | { kind: "custom"; rrule: string };

const FREQ = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" } as const;

export function toRrule(repeat: Repeat): string | null {
  if (repeat.kind === "none") return null;
  if (repeat.kind === "custom") return repeat.rrule.trim().replace(/^RRULE:/i, "").toUpperCase() || null;
  const parts: string[] = [`FREQ=${FREQ[repeat.kind]}`];
  if (repeat.interval > 1) parts.push(`INTERVAL=${String(repeat.interval)}`);
  if (repeat.kind === "weekly" && repeat.days.length > 0) {
    parts.push(`BYDAY=${WEEKDAYS.filter((d) => repeat.days.includes(d)).join(",")}`);
  }
  if (repeat.count !== null && repeat.count > 0) parts.push(`COUNT=${String(repeat.count)}`);
  return parts.join(";");
}

export function fromRrule(rrule: string | null): Repeat {
  if (rrule === null || rrule === "") return { kind: "none" };
  const fields = new Map<string, string>();
  for (const part of rrule.split(";")) {
    const [key, value] = part.split("=");
    if (key && value !== undefined) fields.set(key, value);
  }
  const known = new Set(["FREQ", "INTERVAL", "BYDAY", "COUNT"]);
  if ([...fields.keys()].some((k) => !known.has(k))) return { kind: "custom", rrule };

  const interval = Number(fields.get("INTERVAL") ?? "1");
  const countRaw = fields.get("COUNT");
  const count = countRaw === undefined ? null : Number(countRaw);
  if (!Number.isInteger(interval) || interval < 1 || (count !== null && !Number.isInteger(count))) {
    return { kind: "custom", rrule };
  }
  const byDay = fields.get("BYDAY");
  const freq = fields.get("FREQ");

  if (freq === "WEEKLY") {
    const days = byDay === undefined ? [] : byDay.split(",");
    if (!days.every((d): d is Weekday => (WEEKDAYS as readonly string[]).includes(d))) return { kind: "custom", rrule };
    return { kind: "weekly", interval, days, count };
  }
  if (byDay !== undefined) return { kind: "custom", rrule };
  if (freq === "DAILY") return { kind: "daily", interval, count };
  if (freq === "MONTHLY") return { kind: "monthly", interval, count };
  if (freq === "YEARLY") return { kind: "yearly", interval, count };
  return { kind: "custom", rrule };
}

/**
 * Moves the weekdays of a BYDAY rule by `days` (a series dragged from Monday
 * to Tuesday keeps repeating on Tuesdays). Other rules come back unchanged.
 */
export function shiftByDay(rrule: string | null, days: number): string | null {
  if (rrule === null || days % 7 === 0) return rrule;
  return rrule.replace(/BYDAY=([A-Z0-9,+-]+)/, (_match, list: string) => {
    const shifted = list.split(",").map((token) => {
      const m = /^([+-]?\d*)([A-Z]{2})$/.exec(token);
      const day = m?.[2] as Weekday | undefined;
      if (!m || day === undefined || !WEEKDAYS.includes(day)) return token;
      const index = (((WEEKDAYS.indexOf(day) + days) % 7) + 7) % 7;
      return `${m[1] ?? ""}${WEEKDAYS[index] ?? day}`;
    });
    const plain = shifted.every((t) => (WEEKDAYS as readonly string[]).includes(t));
    const ordered = plain ? WEEKDAYS.filter((d) => shifted.includes(d)) : shifted;
    return `BYDAY=${ordered.join(",")}`;
  });
}
