import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCheck, RefreshCw, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ATTENDANCE_LABEL,
  ATTENDANCE_STATUSES,
  type AttendanceStatus,
  type ClassRow,
  LOW_ATTENDANCE,
  attendanceRate,
  formatSchedule,
  isMissingTable,
  isoWeekday,
  kigaliToday,
} from "@/lib/classes";
import SetupNotice from "@/components/admin/SetupNotice";

interface Mark {
  class_id: string;
  student_id: string;
  session_date: string;
  status: AttendanceStatus;
  note: string | null;
}
interface Enrollment {
  class_id: string;
  student_id: string;
  status: string;
}

const STATUS_STYLE: Record<AttendanceStatus, { on: string; letter: string }> = {
  present: { on: "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-600", letter: "P" },
  late: { on: "bg-amber-500 text-white border-amber-500 hover:bg-amber-500", letter: "L" },
  absent: { on: "bg-red-600 text-white border-red-600 hover:bg-red-600", letter: "A" },
  excused: { on: "bg-slate-500 text-white border-slate-500 hover:bg-slate-500", letter: "E" },
};
const CELL_STYLE: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-900",
  late: "bg-amber-100 text-amber-900",
  absent: "bg-red-100 text-red-900",
  excused: "bg-slate-100 text-slate-700",
};

export default function AttendancePanel({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const today = kigaliToday();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [marks, setMarks] = useState<Mark[]>([]);
  const [classId, setClassId] = useState<string>("");
  const [date, setDate] = useState<string>(today);
  const [draft, setDraft] = useState<Record<string, { status?: AttendanceStatus; note: string }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [c, e, p, a] = await Promise.all([
      supabase.from("classes").select("*").neq("status", "archived").order("name"),
      supabase.from("class_enrollments").select("class_id, student_id, status"),
      supabase.from("profiles").select("id, full_name"),
      supabase.from("attendance").select("class_id, student_id, session_date, status, note").order("session_date", { ascending: false }),
    ]);
    if ([c, e, a].some((r) => isMissingTable(r.error))) {
      setNotSetUp(true);
      setLoading(false);
      return;
    }
    setNotSetUp(false);
    const err = c.error ?? e.error ?? p.error ?? a.error;
    if (err) setError(err.message);
    const cls = (c.data as ClassRow[]) ?? [];
    setClasses(cls);
    setEnrollments((e.data as Enrollment[]) ?? []);
    setNames(new Map((p.data ?? []).map((x) => [x.id, x.full_name?.trim() || "Unnamed student"])));
    setMarks((a.data as Mark[]) ?? []);
    setClassId((prev) => (prev && cls.some((x) => x.id === prev) ? prev : cls.find((x) => x.status === "active")?.id ?? cls[0]?.id ?? ""));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cls = classes.find((c) => c.id === classId);
  const classMarks = useMemo(() => marks.filter((m) => m.class_id === classId), [marks, classId]);

  // Students to mark: those active in the class, plus anyone already marked on that date (so a past
  // day still shows students who have since left).
  const roster = useMemo(() => {
    const ids = new Set(enrollments.filter((e) => e.class_id === classId && e.status === "active").map((e) => e.student_id));
    for (const m of classMarks) if (m.session_date === date) ids.add(m.student_id);
    return [...ids].sort((a, b) => (names.get(a) ?? "").localeCompare(names.get(b) ?? ""));
  }, [enrollments, classMarks, classId, date, names]);

  // Reset the form whenever the class or date changes, pre-filled with saved marks.
  useEffect(() => {
    const d: Record<string, { status?: AttendanceStatus; note: string }> = {};
    for (const id of roster) {
      const m = classMarks.find((x) => x.student_id === id && x.session_date === date);
      d[id] = { status: m?.status, note: m?.note ?? "" };
    }
    setDraft(d);
  }, [roster, classMarks, date]);

  const changed = roster.filter((id) => {
    const m = classMarks.find((x) => x.student_id === id && x.session_date === date);
    const d = draft[id];
    return d?.status && (d.status !== m?.status || (d.note.trim() || null) !== (m?.note ?? null));
  });
  const unmarked = roster.filter((id) => !draft[id]?.status).length;
  const isFuture = date > today;
  const notAClassDay = !!cls && cls.meeting_days.length > 0 && !cls.meeting_days.includes(isoWeekday(date));

  const setStatus = (id: string, status: AttendanceStatus) => setDraft((d) => ({ ...d, [id]: { note: d[id]?.note ?? "", status } }));
  const markAllPresent = () =>
    setDraft((d) => Object.fromEntries(roster.map((id) => [id, { note: d[id]?.note ?? "", status: d[id]?.status ?? "present" }])));

  const save = async () => {
    if (!cls || changed.length === 0 || isFuture) return;
    setSaving(true);
    const rows = changed.map((id) => ({
      class_id: cls.id,
      student_id: id,
      session_date: date,
      status: draft[id].status!,
      note: draft[id].note.trim() || null,
    }));
    const { data, error: err } = await supabase
      .from("attendance")
      .upsert(rows, { onConflict: "class_id,student_id,session_date" })
      .select("student_id");
    setSaving(false);
    if (err || (data?.length ?? 0) !== rows.length) {
      toast({ title: "Attendance not saved", description: err?.message ?? "The database did not accept every mark. Nothing was assumed saved.", variant: "destructive" });
      return;
    }
    toast({ title: "Attendance saved", description: `${rows.length} mark${rows.length === 1 ? "" : "s"} for ${cls.name} on ${date}.` });
    await load();
    onChanged?.();
  };

  // History: last 12 recorded dates for this class, and each student's rate.
  const historyDates = useMemo(() => [...new Set(classMarks.map((m) => m.session_date))].sort().reverse().slice(0, 12), [classMarks]);
  const historyStudents = useMemo(() => {
    const ids = new Set(enrollments.filter((e) => e.class_id === classId).map((e) => e.student_id));
    for (const m of classMarks) ids.add(m.student_id);
    return [...ids]
      .map((id) => {
        const own = classMarks.filter((m) => m.student_id === id);
        const left = enrollments.find((e) => e.class_id === classId && e.student_id === id)?.status === "left";
        return { id, name: names.get(id) ?? "Unnamed student", rate: attendanceRate(own.map((m) => m.status)), days: own.length, left };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [enrollments, classMarks, classId, names]);
  const classRate = attendanceRate(classMarks.map((m) => m.status));
  const lowStudents = historyStudents.filter((s) => !s.left && s.rate !== null && s.rate < LOW_ATTENDANCE);

  if (notSetUp) return <SetupNotice feature="Attendance" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">Attendance</h2>
          <p className="text-sm text-muted-foreground">Mark each student for a class day, then save. You can correct a day later.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="self-end sm:self-auto">
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">Could not load everything: {error}</p>}

      {!loading && classes.length === 0 ? (
        <div className="bg-card rounded-xl shadow-card p-6 text-center">
          <p className="text-foreground font-medium mb-1">No classes yet</p>
          <p className="text-sm text-muted-foreground">Create a class and add students in the Classes tab first.</p>
        </div>
      ) : (
        <>
          <div className="bg-card rounded-xl shadow-card p-4 sm:p-5 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="att-class">Class</Label>
                <Select value={classId} onValueChange={setClassId}>
                  <SelectTrigger id="att-class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name} ({c.level}){c.status !== "active" ? ` · ${c.status}` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {cls && <p className="text-xs text-muted-foreground mt-1">{formatSchedule(cls.meeting_days, cls.start_time, cls.end_time)}</p>}
              </div>
              <div>
                <Label htmlFor="att-date">Date</Label>
                <Input id="att-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
                {isFuture && <p className="text-xs text-destructive mt-1">Attendance can't be recorded for a future date.</p>}
                {!isFuture && notAClassDay && <p className="text-xs text-amber-700 mt-1">This class doesn't normally meet on this day.</p>}
              </div>
            </div>

            {roster.length === 0 ? (
              <p className="text-sm text-muted-foreground">No students in this class. Add them in the Classes tab.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground" aria-live="polite">
                    {roster.length} student{roster.length === 1 ? "" : "s"} · {unmarked} not marked · {changed.length} unsaved change{changed.length === 1 ? "" : "s"}
                  </p>
                  <Button size="sm" variant="outline" onClick={markAllPresent} disabled={unmarked === 0}>
                    <CheckCheck className="w-4 h-4 mr-1" /> Mark the rest present
                  </Button>
                </div>
                <ul className="divide-y divide-border">
                  {roster.map((id) => {
                    const name = names.get(id) ?? "Unnamed student";
                    const d = draft[id] ?? { note: "" };
                    return (
                      <li key={id} className="py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                        <span className="font-medium text-sm text-foreground md:w-48 break-words">{name}</span>
                        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Attendance for ${name}`}>
                          {ATTENDANCE_STATUSES.map((s) => {
                            const on = d.status === s;
                            return (
                              <Button
                                key={s}
                                type="button"
                                size="sm"
                                variant="outline"
                                role="radio"
                                aria-checked={on}
                                className={on ? STATUS_STYLE[s].on : ""}
                                onClick={() => setStatus(id, s)}
                              >
                                {ATTENDANCE_LABEL[s]}
                              </Button>
                            );
                          })}
                        </div>
                        <Input
                          className="md:flex-1 h-9"
                          placeholder="Note (optional; the student can see it)"
                          aria-label={`Note for ${name}`}
                          maxLength={500}
                          value={d.note}
                          onChange={(e) => setDraft((x) => ({ ...x, [id]: { ...d, note: e.target.value } }))}
                        />
                      </li>
                    );
                  })}
                </ul>
                <div className="flex justify-end">
                  <Button onClick={save} disabled={saving || changed.length === 0 || isFuture}>
                    <Save className="w-4 h-4 mr-1" /> {saving ? "Saving…" : `Save attendance${changed.length ? ` (${changed.length})` : ""}`}
                  </Button>
                </div>
              </>
            )}
          </div>

          {cls && (
            <section className="bg-card rounded-xl shadow-card p-4 sm:p-5" aria-labelledby="att-history">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h3 id="att-history" className="font-semibold text-foreground">History: {cls.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {historyDates.length ? `Class attendance ${classRate ?? "—"}% · last ${historyDates.length} recorded day${historyDates.length === 1 ? "" : "s"}` : "No attendance recorded yet"}
                </p>
              </div>
              {lowStudents.length > 0 && (
                <p className="flex gap-2 text-sm bg-amber-50 text-amber-900 border border-amber-200 rounded-lg p-3 mb-3">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  Below {LOW_ATTENDANCE}% attendance: {lowStudents.map((s) => `${s.name} (${s.rate}%)`).join(", ")}.
                </p>
              )}
              {historyDates.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="text-sm min-w-full">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="py-1.5 pr-3 font-medium sticky left-0 bg-card">Student</th>
                        <th className="py-1.5 pr-3 font-medium">Rate</th>
                        {historyDates.map((d) => (
                          <th key={d} className="py-1.5 px-1 font-medium text-center whitespace-nowrap">
                            <button type="button" className="underline-offset-2 hover:underline" onClick={() => setDate(d)} aria-label={`Open ${d}`}>{d.slice(5)}</button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {historyStudents.map((s) => (
                        <tr key={s.id} className="border-t border-border">
                          <td className="py-1.5 pr-3 sticky left-0 bg-card whitespace-nowrap">
                            {s.name}
                            {s.left && <span className="text-xs text-muted-foreground"> (left)</span>}
                          </td>
                          <td className={`py-1.5 pr-3 font-semibold ${s.rate !== null && s.rate < LOW_ATTENDANCE ? "text-destructive" : "text-foreground"}`}>
                            {s.rate === null ? "—" : `${s.rate}%`}
                          </td>
                          {historyDates.map((d) => {
                            const m = classMarks.find((x) => x.student_id === s.id && x.session_date === d);
                            return (
                              <td key={d} className="py-1.5 px-1 text-center">
                                {m ? (
                                  <span className={`inline-block w-6 rounded text-xs font-semibold ${CELL_STYLE[m.status]}`} title={`${ATTENDANCE_LABEL[m.status]}${m.note ? `: ${m.note}` : ""}`}>
                                    <span aria-hidden="true">{STATUS_STYLE[m.status].letter}</span>
                                    <span className="sr-only">{ATTENDANCE_LABEL[m.status]}</span>
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground" aria-label="Not recorded">·</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-xs text-muted-foreground mt-2">P present · L late · A absent · E excused. Excused days don't count against the rate.</p>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
