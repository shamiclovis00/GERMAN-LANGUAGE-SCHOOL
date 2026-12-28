import { describe, expect, it } from "vitest";
import { attendanceRate, formatSchedule, isMissingTable, isoWeekday, kigaliToday } from "@/lib/classes";

describe("formatSchedule", () => {
  it("lists days in order with times", () => {
    expect(formatSchedule([5, 1, 3], "08:00:00", "10:00:00")).toBe("Mon, Wed, Fri · 08:00–10:00");
  });
  it("uses friendly names for common patterns", () => {
    expect(formatSchedule([1, 2, 3, 4, 5], "17:30", "19:30")).toBe("Weekdays · 17:30–19:30");
    expect(formatSchedule([6, 7], null, null)).toBe("Weekends");
    expect(formatSchedule([1, 2, 3, 4, 5, 6, 7], null, null)).toBe("Every day");
  });
  it("handles missing parts", () => {
    expect(formatSchedule([], null, null)).toBe("No schedule set");
    expect(formatSchedule(null, "09:00", null)).toBe("from 09:00");
    expect(formatSchedule([2, 2, 9], null, null)).toBe("Tue");
  });
});

describe("attendanceRate", () => {
  it("counts present and late as attended", () => {
    expect(attendanceRate(["present", "late", "absent", "present"])).toBe(75);
  });
  it("leaves excused days out of the total", () => {
    expect(attendanceRate(["present", "excused", "absent"])).toBe(50);
    expect(attendanceRate(["excused"])).toBeNull();
  });
  it("is null with no records", () => {
    expect(attendanceRate([])).toBeNull();
  });
});

describe("dates", () => {
  it("gives Kigali's date, not the device's", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Kigali (UTC+2).
    expect(kigaliToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(kigaliToday(new Date("2026-12-31T12:00:00Z"))).toBe("2026-12-31");
  });
  it("gives ISO weekdays", () => {
    expect(isoWeekday("2026-12-28")).toBe(1); // Monday
    expect(isoWeekday("2026-12-27")).toBe(7); // Sunday
  });
});

describe("isMissingTable", () => {
  it("recognises a not-yet-created table", () => {
    expect(isMissingTable({ code: "PGRST205", message: "Could not find the table 'public.classes'" })).toBe(true);
    expect(isMissingTable({ code: "42P01", message: 'relation "classes" does not exist' })).toBe(true);
    expect(isMissingTable({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});
