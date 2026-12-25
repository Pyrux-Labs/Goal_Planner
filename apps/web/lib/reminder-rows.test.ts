import { Temporal } from "@gp/core";
import { describe, expect, it } from "vitest";
import { nextJob, parkedJob, reminderFromRow, type ScheduleRow } from "./reminder-rows";

describe("reminderFromRow", () => {
  it("maps the SQL row into a core series with its exceptions", () => {
    const r = reminderFromRow({
      offset_minutes: 30,
      item: { id: "i", all_day: false, dtstart: "2027-06-01T10:00:00", tzid: "UTC", duration_minutes: 45, rrule: "FREQ=DAILY" },
      exceptions: [
        { occurrence_date: "2027-06-02", cancelled: true, dtstart: null, duration_minutes: null },
        { occurrence_date: "2027-06-03", cancelled: false, dtstart: "2027-06-03T18:00:00", duration_minutes: 15 },
        { cancelled: true },
      ],
    });
    expect(r?.offsetMinutes).toBe(30);
    expect(r?.series).toEqual({ id: "i", allDay: false, dtstart: "2027-06-01T10:00:00", tzid: "UTC", durationMinutes: 45, rrule: "FREQ=DAILY" });
    expect(r?.exceptions.map((e) => [e.occurrenceDate, e.cancelled, e.dtstart, e.durationMinutes])).toEqual([
      ["2027-06-02", true, null, null],
      ["2027-06-03", false, "2027-06-03T18:00:00", 15],
    ]);
  });

  it("rejects rows without the fields a series needs", () => {
    expect(reminderFromRow({ offset_minutes: 0, item: { id: "i" }, exceptions: [] })).toBeNull();
    expect(reminderFromRow({ offset_minutes: 0, item: null, exceptions: null })).toBeNull();
  });
});

describe("nextJob / parkedJob", () => {
  const now = Temporal.Instant.from("2027-06-01T12:00:00Z");
  const daily = { id: "i", all_day: false, dtstart: "2027-06-01T10:00:00", tzid: "UTC", duration_minutes: 45, rrule: "FREQ=DAILY" };
  const row = (partial: Partial<ScheduleRow> = {}): ScheduleRow => ({
    reminder_id: "r",
    user_id: "u",
    timezone: "UTC",
    quiet_start: "00:00:00",
    quiet_end: "00:00:00",
    offset_minutes: 30,
    item: daily,
    exceptions: [],
    ...partial,
  });

  it("is the next day's one once today's went by", () => {
    expect(nextJob(row(), now)).toEqual({ reminder_id: "r", user_id: "u", occurrence_date: "2027-06-02", fire_at: "2027-06-02T09:30:00Z" });
  });

  it("waits for the quiet hours to end", () => {
    expect(nextJob(row({ quiet_start: "22:00:00", quiet_end: "11:15:00" }), now)?.fire_at).toBe("2027-06-02T11:15:00Z");
  });

  it("has nothing for an item that is over, nor for a row it can't read", () => {
    expect(nextJob(row({ item: { ...daily, rrule: null } }), now)).toBeNull();
    expect(nextJob(row({ item: null }), now)).toBeNull();
  });

  it("throws for a zone that doesn't exist: the job parks that reminder and goes on", () => {
    expect(() => nextJob(row({ item: { ...daily, tzid: "Mars/Olympus" } }), now)).toThrow(RangeError);
  });

  it("parks a reminder where nothing takes it", () => {
    expect(parkedJob(row(), now)).toEqual({ reminder_id: "r", user_id: "u", occurrence_date: "2027-06-01", fire_at: "infinity" });
  });
});
