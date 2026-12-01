import { describe, expect, it } from "vitest";
import { reminderFromRow } from "./reminder-rows";

describe("reminderFromRow", () => {
  it("maps the SQL row into a core series with its exceptions", () => {
    const r = reminderFromRow({
      reminder_id: "r",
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
    expect(reminderFromRow({ reminder_id: "r", offset_minutes: 0, item: { id: "i" }, exceptions: [] })).toBeNull();
    expect(reminderFromRow({ reminder_id: "r", offset_minutes: 0, item: null, exceptions: null })).toBeNull();
  });
});
