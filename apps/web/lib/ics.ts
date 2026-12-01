import { parseDate, parseLocalDateTime } from "@gp/core";
import ical, { ICalCalendarMethod } from "ical-generator";

export interface IcsItem {
  id: string;
  title: string;
  notes: string | null;
  location: string | null;
  all_day: boolean;
  dtstart: string;
  tzid: string;
  duration_minutes: number;
  rrule: string | null;
}

export interface IcsException {
  item_id: string;
  occurrence_date: string;
  cancelled: boolean;
}

const compact = (d: { toString(): string }) => d.toString().replaceAll("-", "");
const compactTime = (t: { toString(): string }) => t.toString().slice(0, 8).replaceAll(":", "").padEnd(6, "0");

/** RRULE (+ EXDATE) inserted verbatim: ical-generator ignores `exclude` with a raw rule. */
function rule(rrule: string | null, exdate: string | null): string | null {
  if (!rrule) return null;
  return exdate ? `RRULE:${rrule}\r\n${exdate}` : `RRULE:${rrule}`;
}

/**
 * Builds an .ics with one VEVENT per series: the RRULE is exported as is and
 * cancelled occurrences become EXDATEs, so Google/Apple/Outlook expand it
 * the same way @gp/core does.
 */
export function buildIcs(items: readonly IcsItem[], exceptions: readonly IcsException[], name = "Goal Planner"): string {
  const cal = ical({ name, prodId: { company: "Pyrux", product: "Goal Planner", language: "ES" } });
  cal.method(ICalCalendarMethod.PUBLISH);

  for (const item of items) {
    const local = parseLocalDateTime(item.dtstart);
    const cancelled = exceptions.filter((e) => e.item_id === item.id && e.cancelled).map((e) => parseDate(e.occurrence_date));

    if (item.all_day) {
      const start = local.toPlainDate();
      const days = Math.max(1, Math.ceil(item.duration_minutes / 1440));
      cal.createEvent({
        id: item.id,
        summary: item.title,
        description: item.notes,
        location: item.location,
        allDay: true,
        start: start.toString(),
        end: start.add({ days }).toString(),
        repeating: rule(item.rrule, cancelled.length ? `EXDATE;VALUE=DATE:${cancelled.map(compact).join(",")}` : null),
      });
      continue;
    }

    const start = local.toZonedDateTime(item.tzid);
    const time = local.toPlainTime();
    cal.createEvent({
      id: item.id,
      summary: item.title,
      description: item.notes,
      location: item.location,
      // Temporal values, not Date: a Date is formatted in the machine's zone
      // under the item's TZID (3 h off on a UTC server for Argentina).
      start,
      end: start.add({ minutes: item.duration_minutes }),
      timezone: item.tzid,
      repeating: rule(
        item.rrule,
        cancelled.length
          ? `EXDATE;TZID=${item.tzid}:${cancelled.map((d) => `${compact(d)}T${compactTime(time)}`).join(",")}`
          : null,
      ),
    });
  }

  return cal.toString();
}

