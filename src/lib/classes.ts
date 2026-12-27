/** Shared helpers for classes and attendance (admin + student views). */

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export const CLASS_MODES = { inperson: "In-person", online: "Online", hybrid: "Hybrid" } as const;
export type ClassMode = keyof typeof CLASS_MODES;

/** ISO weekdays: 1 = Monday ... 7 = Sunday (matches the database). */
export const WEEKDAYS: { n: number; short: string; long: string }[] = [
  { n: 1, short: "Mon", long: "Monday" },
  { n: 2, short: "Tue", long: "Tuesday" },
  { n: 3, short: "Wed", long: "Wednesday" },
  { n: 4, short: "Thu", long: "Thursday" },
  { n: 5, short: "Fri", long: "Friday" },
  { n: 6, short: "Sat", long: "Saturday" },
  { n: 7, short: "Sun", long: "Sunday" },
];

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};

export interface ClassRow {
  id: string;
  name: string;
  level: string;
  class_mode: string;
  meeting_days: number[];
  start_time: string | null;
  end_time: string | null;
  starts_on: string | null;
  ends_on: string | null;
  location: string | null;
  notes: string | null;
  status: string;
}

/** "08:00:00" -> "08:00" */
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

/** e.g. "Mon, Wed, Fri · 08:00–10:00"; "Weekdays" / "Every day" when it reads better. */
export function formatSchedule(days: number[] | null | undefined, start?: string | null, end?: string | null): string {
  const d = [...new Set(days ?? [])].filter((n) => n >= 1 && n <= 7).sort((a, b) => a - b);
  let dayText = "";
  if (d.length === 7) dayText = "Every day";
  else if (d.join() === "1,2,3,4,5") dayText = "Weekdays";
  else if (d.join() === "6,7") dayText = "Weekends";
  else dayText = d.map((n) => WEEKDAYS[n - 1].short).join(", ");
  const time = start && end ? `${hhmm(start)}–${hhmm(end)}` : start ? `from ${hhmm(start)}` : "";
  if (!dayText && !time) return "No schedule set";
  return [dayText, time].filter(Boolean).join(" · ");
}

/** Today's date in Kigali as YYYY-MM-DD (the school's day, whatever the device's time zone). */
export function kigaliToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** ISO weekday (1–7) of a YYYY-MM-DD date. */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Attendance rate: present and late count as attended; excused days are left out
 * of the total (they neither help nor hurt). Returns null when nothing is countable.
 */
export function attendanceRate(statuses: string[]): number | null {
  const counted = statuses.filter((s) => s !== "excused");
  if (counted.length === 0) return null;
  const attended = counted.filter((s) => s === "present" || s === "late").length;
  return Math.round((attended / counted.length) * 100);
}

/** Below this rate a student is flagged for follow-up. */
export const LOW_ATTENDANCE = 75;

/** True when the error means the classes tables have not been created yet (migration not applied). */
export function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message ?? "");
}
