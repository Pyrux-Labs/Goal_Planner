import * as chrono from "chrono-node";
import { Temporal } from "./dates";

/**
 * Free, local natural-language quick add (es/en). Turns
 * "gym lun mie vie 19hs" or "inyección todos los lunes 9 veces" into an
 * editable draft. Own rules for time, duration, recurrence and relative days
 * (predictable, testable); chrono-node only for calendar dates ("15/12",
 * "3 de enero"). Never throws: whatever is not understood stays in the title.
 */

export type QuickAddLocale = "es" | "en";

export interface QuickAddDraft {
  title: string;
  kind: "task" | "habit" | "event";
  date: Temporal.PlainDate;
  /** null = all day */
  time: Temporal.PlainTime | null;
  durationMinutes: number;
  rrule: string | null;
}

export interface QuickAddContext {
  locale: QuickAddLocale;
  today: Temporal.PlainDate;
}

type Day = "MO" | "TU" | "WE" | "TH" | "FR" | "SA" | "SU";
const ORDER: readonly Day[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const ISO: Record<Day, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };

// Accent-folded weekday names, longest first. No "mi"/"do" (Spanish words).
const DAY_WORDS: readonly [Day, string][] = [
  ["MO", "lunes|lun|mondays?|mon"],
  ["TU", "martes|mar|tuesdays?|tues|tue"],
  ["WE", "miercoles|mie|wednesdays?|wed"],
  ["TH", "jueves|jue|thursdays?|thurs|thu"],
  ["FR", "viernes|vie|fridays?|fri"],
  ["SA", "sabados?|sab|saturdays?|sat"],
  ["SU", "domingos?|dom|sundays?|sun"],
];
const ANY_DAY = DAY_WORDS.map(([, w]) => w).join("|");
const B = "(?<![\\p{L}\\d])";
const E = "(?![\\p{L}\\d])";
/** Number start: not inside a date like "12/12" or a decimal. */
const N = "(?<![\\p{L}\\d/.:-])";

const NUMBER_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5,
  seis: 6, six: 6, siete: 7, seven: 7, ocho: 8, eight: 8, nueve: 9, nine: 9, diez: 10, ten: 10,
  doce: 12, twelve: 12, quince: 15, fifteen: 15, veinte: 20, twenty: 20, treinta: 30, thirty: 30,
};
const NUM = `(\\d{1,3}|${Object.keys(NUMBER_WORDS).join("|")})`;
const toNumber = (s: string): number => NUMBER_WORDS[s] ?? Number(s);

function dayOf(word: string): Day | undefined {
  for (const [day, words] of DAY_WORDS) {
    if (new RegExp(`^(?:${words})$`, "u").test(word)) return day;
  }
  return undefined;
}

/** Lowercase, accents removed, same length as the input (so indexes map back). */
function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const f = ch.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    out += f.length === ch.length ? f : ch.toLowerCase();
  }
  return out;
}

/** Matches against folded text and remembers which spans were consumed. */
class Scanner {
  readonly original: string;
  readonly folded: string;
  private readonly cuts: { start: number; end: number }[] = [];

  constructor(text: string) {
    this.original = text.normalize("NFC");
    this.folded = fold(this.original);
  }

  take(re: RegExp): RegExpExecArray | null {
    const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    for (let m = global.exec(this.folded); m !== null; m = global.exec(this.folded)) {
      if (m[0].length === 0) {
        global.lastIndex += 1;
        continue;
      }
      const start = m.index;
      const end = start + m[0].length;
      if (!this.cuts.some((c) => c.start < end && start < c.end)) {
        this.cuts.push({ start, end });
        return m;
      }
    }
    return null;
  }

  untakeLast(): void {
    this.cuts.pop();
  }

  cut(start: number, end: number): void {
    this.cuts.push({ start, end });
  }

  /** Remaining text with consumed spans blanked (original casing). */
  rest(): string {
    let out = "";
    for (let i = 0; i < this.original.length; i++) {
      out += this.cuts.some((c) => i >= c.start && i < c.end) ? " " : (this.original[i] ?? "");
    }
    return out;
  }
}

// ------------------------------------------------------------------- pieces

function takeCount(s: Scanner): number | null {
  const m = s.take(new RegExp(`${B}${NUM}\\s*(?:veces|vez|times)${E}`, "u"));
  return m?.[1] ? toNumber(m[1]) : null;
}

interface Recurrence {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  byDay: Day[];
}

function takeRecurrence(s: Scanner, locale: QuickAddLocale): Recurrence | null {
  const weekdays = s.take(
    new RegExp(
      `${B}(?:(?:todos\\s+los\\s+)?dias\\s+(?:de\\s+semana|habiles|laborables)|de\\s+lunes\\s+a\\s+viernes|(?:every\\s+)?weekdays|monday\\s+(?:to|through)\\s+friday)${E}`,
      "u",
    ),
  );
  if (weekdays) return { freq: "WEEKLY", interval: 1, byDay: ["MO", "TU", "WE", "TH", "FR"] };

  if (s.take(new RegExp(`${B}(?:(?:todos\\s+los\\s+)?fines\\s+de\\s+semana|(?:every\\s+)?weekends)${E}`, "u"))) {
    return { freq: "WEEKLY", interval: 1, byDay: ["SA", "SU"] };
  }

  const n = s.take(
    new RegExp(`${B}(?:cada|every)\\s+${NUM}\\s+(dias?|semanas?|mes(?:es)?|anos?|days?|weeks?|months?|years?)${E}`, "u"),
  );
  if (n?.[1] && n[2]) {
    const unit = n[2];
    const freq = unit.startsWith("d") ? "DAILY" : /^(s|w)/.test(unit) ? "WEEKLY" : /^(me|mo)/.test(unit) ? "MONTHLY" : "YEARLY";
    return { freq, interval: Math.max(1, toNumber(n[1])), byDay: [] };
  }

  // Per locale: in Spanish "daily" is a meeting, not a rule.
  const simple: Record<QuickAddLocale, readonly [Recurrence["freq"], string][]> = {
    es: [
      ["DAILY", "todos\\s+los\\s+dias|cada\\s+dia|a\\s+diario|diariamente|diario"],
      ["WEEKLY", "todas\\s+las\\s+semanas|cada\\s+semana|semanalmente|semanal"],
      ["MONTHLY", "todos\\s+los\\s+meses|cada\\s+mes|mensualmente|mensual"],
      ["YEARLY", "todos\\s+los\\s+anos|cada\\s+ano|anualmente|anual"],
    ],
    en: [
      ["DAILY", "every\\s*day|daily"],
      ["WEEKLY", "every\\s+week|weekly"],
      ["MONTHLY", "every\\s+month|monthly"],
      ["YEARLY", "every\\s+year|yearly|annually"],
    ],
  };
  for (const [freq, words] of simple[locale]) {
    if (s.take(new RegExp(`${B}(?:${words})${E}`, "u"))) return { freq, interval: 1, byDay: [] };
  }

  // Weekday lists: "lun mie vie", "lunes, miércoles y viernes", "todos los lunes", "every monday", "los martes".
  const lead = "(?:todos\\s+los|todas\\s+las|cada|every|each|los|on)";
  const list = s.take(
    new RegExp(`${B}(?:${lead}\\s+)?(?:${ANY_DAY})(?:\\s*(?:,|\\by\\b|\\be\\b|\\band\\b|&|/)?\\s*(?:${ANY_DAY})${E})*${E}`, "u"),
  );
  if (list) {
    const words = list[0].split(/[^\p{L}]+/u).map(dayOf).filter((d): d is Day => d !== undefined);
    const days = ORDER.filter((d) => words.includes(d));
    const repeating = new RegExp(`^(?:todos\\s+los|todas\\s+las|cada|every|each|los)\\s`, "u").test(list[0]) || /(?:ys|os)$/.test(list[0]);
    if (days.length >= 2 || (repeating && days.length === 1)) return { freq: "WEEKLY", interval: 1, byDay: days };
    s.untakeLast(); // a single weekday ("el jueves") is a date, handled later
  }
  return null;
}

interface Clock {
  time: Temporal.PlainTime;
  durationMinutes: number | null;
}

function clock(hour: number, minute: number, meridiem?: string): Temporal.PlainTime | null {
  let h = hour;
  if (meridiem) {
    const pm = meridiem.startsWith("p") || /noche|tarde|night|evening|afternoon/.test(meridiem);
    const am = meridiem.startsWith("a") || /manana|morning/.test(meridiem);
    if (pm && h < 12) h += 12;
    if (am && h === 12) h = 0;
  }
  if (h > 23 || minute > 59) return null;
  return new Temporal.PlainTime(h, minute);
}

function takeTime(s: Scanner): Clock | null {
  const part = "(de\\s+la\\s+(?:manana|tarde|noche)|in\\s+the\\s+(?:morning|afternoon|evening)|at\\s+night|a\\.?m\\.?|p\\.?m\\.?)";

  // Ranges: "de 10 a 12", "10-12hs", "from 9 to 11am", "10:30 a 12"
  const range = s.take(
    new RegExp(
      `${N}(?:de\\s+|from\\s+|entre\\s+(?:las\\s+)?)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:hs?\\s*)?(?:a|to|-|y|and|until|hasta)\\s*(?:las\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:hs|h|hrs)?\\s*${part}?${E}`,
      "u",
    ),
  );
  if (range?.[1] && range[3]) {
    const meridiem = range[5];
    const end = clock(Number(range[3]), Number(range[4] ?? 0), meridiem);
    // "9 to 6pm": the meridiem belongs to the end; "8-11pm" applies to both.
    const withMeridiem = clock(Number(range[1]), Number(range[2] ?? 0), meridiem);
    const start =
      end && withMeridiem && Temporal.PlainTime.compare(end, withMeridiem) > 0
        ? withMeridiem
        : clock(Number(range[1]), Number(range[2] ?? 0));
    if (start && end && Temporal.PlainTime.compare(end, start) > 0) {
      return { time: start, durationMinutes: start.until(end).total("minutes") };
    }
    s.untakeLast();
  }

  const patterns: readonly RegExp[] = [
    new RegExp(`${N}(?:a\\s+las?\\s+|at\\s+|@\\s*)?(\\d{1,2})(?:[:.](\\d{2}))?\\s*${part}`, "u"),
    new RegExp(`${B}(?:a\\s+las?|at|@)\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*(?:hs|h|hrs|horas?))?${E}`, "u"),
    new RegExp(`${N}(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:hs|h|hrs)${E}`, "u"),
    new RegExp(`${N}(\\d{1,2})[:.](\\d{2})(?![\\p{L}\\d/.:])`, "u"),
  ];
  for (const re of patterns) {
    const m = s.take(re);
    if (!m?.[1]) continue;
    const t = clock(Number(m[1]), Number(m[2] ?? 0), m[3]);
    if (t) return { time: t, durationMinutes: null };
    s.untakeLast();
  }

  if (s.take(new RegExp(`${B}(?:al\\s+|a\\s+)?(?:mediodia|noon)${E}`, "u"))) {
    return { time: new Temporal.PlainTime(12, 0), durationMinutes: null };
  }
  return null;
}

function takeDuration(s: Scanner): number | null {
  const m = s.take(
    new RegExp(
      `${B}(?:por|durante|for)\\s+(?:${NUM}|(\\d+[.,]\\d+)|media)\\s*(h|hs|hrs?|horas?|hours?|min|mins|minutos?|minutes?)?${E}`,
      "u",
    ),
  );
  if (m) {
    const amount = m[2] ? Number(m[2].replace(",", ".")) : m[1] ? toNumber(m[1]) : 0.5;
    const unit = m[3] ?? "h";
    const minutes = /^m/.test(unit) ? amount : amount * 60;
    if (minutes > 0) return Math.round(minutes);
  }
  const bare = s.take(new RegExp(`${B}(\\d{1,3})\\s*(?:min|mins|minutos|minutes)${E}`, "u"));
  return bare?.[1] ? Number(bare[1]) : null;
}

function nextWeekday(from: Temporal.PlainDate, day: Day, allowSame: boolean): Temporal.PlainDate {
  let diff = (ISO[day] - from.dayOfWeek + 7) % 7;
  if (diff === 0 && !allowSame) diff = 7;
  return from.add({ days: diff });
}

function takeRelativeDate(s: Scanner, today: Temporal.PlainDate): Temporal.PlainDate | null {
  if (s.take(new RegExp(`${B}(?:pasado\\s+manana|the\\s+day\\s+after\\s+tomorrow|day\\s+after\\s+tomorrow)${E}`, "u"))) {
    return today.add({ days: 2 });
  }
  if (s.take(new RegExp(`${B}(?:hoy|today|tonight|esta\\s+noche)${E}`, "u"))) return today;
  if (s.take(new RegExp(`${B}(?:manana|tomorrow)${E}`, "u"))) return today.add({ days: 1 });

  const inN = s.take(new RegExp(`${B}(?:en|in|dentro\\s+de)\\s+${NUM}\\s+(dias?|semanas?|days?|weeks?)${E}`, "u"));
  if (inN?.[1] && inN[2]) {
    const n = toNumber(inN[1]);
    return /^(s|w)/.test(inN[2]) ? today.add({ weeks: n }) : today.add({ days: n });
  }
  if (s.take(new RegExp(`${B}(?:la\\s+semana\\s+que\\s+viene|la\\s+proxima\\s+semana|next\\s+week)${E}`, "u"))) {
    return today.add({ weeks: 1 });
  }

  // With a lead word ("el jueves", "next tue") abbreviations are fine; bare,
  // only full names (so "ir al mar" keeps its "mar").
  const fullNames = "lunes|martes|miercoles|jueves|viernes|sabado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
  const single =
    s.take(
      new RegExp(`${B}(?:el\\s+proximo\\s+|el\\s+|este\\s+|proximo\\s+|on\\s+|this\\s+|next\\s+)(${ANY_DAY})(?:\\s+que\\s+viene|\\s+proximo)?${E}`, "u"),
    ) ??
    s.take(new RegExp(`${B}(${fullNames})(?:\\s+que\\s+viene|\\s+proximo)?${E}`, "u")) ??
    // A bare abbreviation counts only right before a time: "vie 9hs".
    s.take(new RegExp(`${B}(${ANY_DAY})(?=\\s+\\d)`, "u"));
  if (single?.[1]) {
    const day = dayOf(single[1]);
    if (day) return nextWeekday(today, day, false);
    s.untakeLast();
  }
  return null;
}

function takeCalendarDate(s: Scanner, ctx: QuickAddContext): Temporal.PlainDate | null {
  const reference = new Date(ctx.today.year, ctx.today.month - 1, ctx.today.day, 12, 0);
  const text = s.rest();
  const results =
    ctx.locale === "es"
      ? chrono.es.parse(text, reference, { forwardDate: true })
      : [
          // Day-first numbers ("10/02"), but en.GB reads "december 25" as a
          // year, so month-name dates fall back to the US parser.
          ...chrono.en.GB.parse(text, reference, { forwardDate: true }),
          ...chrono.en
            .parse(text, reference, { forwardDate: true })
            .filter((r) => !/\d\s*[/.-]\s*\d/.test(r.text)),
        ];
  for (const result of results) {
    const { start } = result;
    // Weekdays are handled by the rules above ("mar" is also the sea).
    if (!start.isCertain("day")) continue;
    const year = start.get("year");
    const month = start.get("month");
    const day = start.get("day");
    if (year === null || month === null || day === null) continue;
    try {
      const date = Temporal.PlainDate.from({ year, month, day }, { overflow: "reject" });
      s.cut(result.index, result.index + result.text.length);
      return date;
    } catch {
      continue;
    }
  }
  return null;
}

const EDGE_WORDS = new Set([
  "el", "la", "los", "las", "a", "al", "en", "de", "del", "y", "e", "para", "por", "con",
  "on", "at", "the", "in", "for", "and", "every", "each", "to", "from", "-", ",", ".", ":", "@",
]);

function cleanTitle(raw: string): string {
  const words = raw.split(/\s+/).filter(Boolean);
  while (words.length > 0 && EDGE_WORDS.has(fold(words[0] ?? ""))) words.shift();
  while (words.length > 0 && EDGE_WORDS.has(fold(words.at(-1) ?? ""))) words.pop();
  const title = words.join(" ").replace(/\s+([,.;:])/g, "$1").replace(/[,;:]+$/, "");
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// --------------------------------------------------------------------- main

export function parseQuickAdd(input: string, ctx: QuickAddContext): QuickAddDraft {
  const s = new Scanner(input.trim());

  const count = takeCount(s);
  const recurrence = takeRecurrence(s, ctx.locale);
  const time = takeTime(s);
  const duration = takeDuration(s);
  const date = takeRelativeDate(s, ctx.today) ?? takeCalendarDate(s, ctx);

  let start = date ?? ctx.today;
  if (recurrence && recurrence.byDay.length > 0 && !date) {
    const candidates = recurrence.byDay.map((d) => nextWeekday(ctx.today, d, true));
    start = candidates.sort((a, b) => Temporal.PlainDate.compare(a, b))[0] ?? ctx.today;
  }

  let rrule: string | null = null;
  if (recurrence || count !== null) {
    const r = recurrence ?? { freq: "DAILY", interval: 1, byDay: [] };
    const parts = [`FREQ=${r.freq}`];
    if (r.interval > 1) parts.push(`INTERVAL=${String(r.interval)}`);
    if (r.byDay.length > 0) parts.push(`BYDAY=${r.byDay.join(",")}`);
    if (count !== null && count > 0) parts.push(`COUNT=${String(count)}`);
    rrule = parts.join(";");
  }

  const kind: QuickAddDraft["kind"] =
    count !== null ? "task" : recurrence ? "habit" : time ? "event" : "task";

  return {
    title: cleanTitle(s.rest()),
    kind,
    date: start,
    time: time?.time ?? null,
    durationMinutes: time ? (time.durationMinutes ?? duration ?? 60) : (duration ?? 0),
    rrule,
  };
}

/** Same as parseQuickAdd with plain strings in and out (for the client sheet). */
export function quickAddDraft(
  input: string,
  locale: QuickAddLocale,
  today: string,
): { title: string; kind: QuickAddDraft["kind"]; date: string; time: string | null; durationMinutes: number; rrule: string | null } {
  const d = parseQuickAdd(input, { locale, today: Temporal.PlainDate.from(today) });
  return { ...d, date: d.date.toString(), time: d.time ? d.time.toString().slice(0, 5) : null };
}
