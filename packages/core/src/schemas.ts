import { z } from "zod";
import { isValidTimeZone } from "./dates";
import { GOAL_ICONS } from "./goal-icons";

/**
 * Input schemas shared by Server Actions, the REST API and MCP. They mirror
 * the payloads of the Postgres domain functions (snake_case keys), and the
 * database re-validates everything with CHECK constraints and RLS.
 */

const isoDate = z.iso.date();
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Expected local date-time YYYY-MM-DDTHH:mm[:ss]");

const WEEKDAY = "(?:MO|TU|WE|TH|FR|SA|SU)";
const listOf = (value: string) => `${value}(?:,${value})*`;
const RULE_PARTS = [
  "INTERVAL=[1-9][0-9]{0,3}",
  "COUNT=[1-9][0-9]{0,3}",
  "UNTIL=[0-9]{4}(?:0[1-9]|1[0-2])(?:0[1-9]|[12][0-9]|3[01])(?:T(?:[01][0-9]|2[0-3])[0-5][0-9][0-5][0-9]Z)?",
  `BYDAY=${listOf(`(?:[+-]?[1-9][0-9]?)?${WEEKDAY}`)}`,
  `BYMONTHDAY=${listOf("[+-]?[1-9][0-9]?")}`,
  `BYMONTH=${listOf("[1-9][0-9]?")}`,
  `BYYEARDAY=${listOf("[+-]?[1-9][0-9]{0,2}")}`,
  `BYWEEKNO=${listOf("[+-]?[1-9][0-9]?")}`,
  `BYSETPOS=${listOf("[+-]?[1-9][0-9]{0,2}")}`,
  `WKST=${WEEKDAY}`,
];

/** The rules the app can read. Same shape as `private.is_valid_rrule` in the database. */
export const RRULE_PATTERN = new RegExp(`^FREQ=(?:DAILY|WEEKLY|MONTHLY|YEARLY)(?:;(?:${RULE_PARTS.join("|")}))*$`);

/** Whether the database takes the rule: its shape, no part twice, and an UNTIL on a day that exists. */
export function isRrule(rrule: string): boolean {
  if (rrule.length > 500 || !RRULE_PATTERN.test(rrule)) return false;
  const names = rrule.split(";").map((part) => part.slice(0, part.indexOf("=")));
  if (new Set(names).size !== names.length) return false;
  const until = /;UNTIL=(\d{4})(\d{2})(\d{2})/.exec(rrule);
  return until === null || isoDate.safeParse(until.slice(1).join("-")).success;
}

export const itemKind = z.enum(["task", "habit", "event"]);
export const visibility = z.enum(["private", "friends", "members"]);
export const scope = z.enum(["all", "this", "following"]);
export const timeZone = z.string().refine(isValidTimeZone, "Unknown time zone");

const itemFields = {
  goal_id: z.uuid().nullable(),
  kind: itemKind,
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).nullable(),
  location: z.string().max(500).nullable(),
  color: z.string().max(32).nullable(),
  all_day: z.boolean(),
  dtstart: z.union([isoDate, localDateTime]),
  tzid: timeZone,
  duration_minutes: z.int().min(0).max(525600),
  rrule: z.string().max(500).regex(RRULE_PATTERN).refine(isRrule, "Not a repeat rule").nullable(),
  series_end: isoDate.nullable(),
  visibility,
};

export const itemCreate = z
  .object(itemFields)
  .partial()
  .required({ kind: true, title: true, dtstart: true })
  .strict();
export type ItemCreate = z.infer<typeof itemCreate>;

export const itemPatch = z.object(itemFields).partial().strict();
export type ItemPatch = z.infer<typeof itemPatch>;

/** Fields that can be overridden for a single occurrence. */
export const occurrencePatch = z
  .object({
    title: itemFields.title,
    notes: itemFields.notes,
    location: itemFields.location,
    dtstart: localDateTime,
    duration_minutes: itemFields.duration_minutes,
  })
  .partial()
  .strict();

export const entryStatus = z.enum(["done", "undone", "skipped"]);

export const setEntry = z.object({
  item_id: z.uuid(),
  occurrence: isoDate,
  status: entryStatus,
  note: z.string().max(1000).nullable().optional(),
});

export const goalFields = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(5000).nullable(),
    color: z.string().max(32).nullable(),
    category: z.string().max(40).nullable(),
    icon: z.enum(GOAL_ICONS),
    start_date: isoDate,
    end_date: isoDate,
  })
  .strict();

export const goalCreate = goalFields
  .partial()
  .required({ title: true, start_date: true, end_date: true })
  .refine((g) => g.end_date >= g.start_date, { error: "end_date must not be before start_date", path: ["end_date"] });
export type GoalCreate = z.infer<typeof goalCreate>;

export const goalPatch = goalFields.partial();

/** Every domain write returns the action id that undo() takes. */
export const actionResult = z.object({ action_id: z.number().int() });

// ---------------------------------------------------------------- profiles

export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;
export const username = z.string().trim().toLowerCase().regex(USERNAME_PATTERN);
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/);

export const profilePatch = z
  .object({
    username,
    display_name: z.string().trim().max(80).nullable(),
    timezone: timeZone,
    locale: z.enum(["es", "en"]),
    week_start: z.union([z.literal(1), z.literal(7)]),
    quiet_start: timeOfDay,
    quiet_end: timeOfDay,
    default_visibility: visibility,
  })
  .partial()
  .strict();
export type ProfilePatch = z.infer<typeof profilePatch>;
