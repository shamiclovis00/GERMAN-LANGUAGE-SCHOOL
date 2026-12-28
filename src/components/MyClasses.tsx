import { useEffect, useState } from "react";
import { CalendarCheck, Clock, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ATTENDANCE_LABEL, type AttendanceStatus, CLASS_MODES, LOW_ATTENDANCE, attendanceRate, formatSchedule } from "@/lib/classes";

interface MyClass {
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
  status: string;
}
interface Mark {
  class_id: string;
  session_date: string;
  status: AttendanceStatus;
  note: string | null;
}

const CELL: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-900",
  late: "bg-amber-100 text-amber-900",
  absent: "bg-red-100 text-red-900",
  excused: "bg-slate-100 text-slate-700",
};

/**
 * The signed-in student's classes (schedule only, via my_classes()) and their own attendance.
 * Renders nothing when the student has no classes or the feature isn't set up yet.
 */
export default function MyClasses({ userId }: { userId: string }) {
  const [classes, setClasses] = useState<MyClass[] | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [c, a] = await Promise.all([
        supabase.rpc("my_classes"),
        supabase.from("attendance").select("class_id, session_date, status, note").eq("student_id", userId).order("session_date", { ascending: false }),
      ]);
      if (cancelled) return;
      setClasses(c.error ? [] : ((c.data as MyClass[]) ?? []));
      setMarks(a.error ? [] : ((a.data as Mark[]) ?? []));
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!classes || classes.length === 0) return null;

  return (
    <section className="mb-12" aria-labelledby="my-classes">
      <h2 id="my-classes" className="font-display text-2xl font-bold text-foreground mb-4">My classes</h2>
      <div className="grid md:grid-cols-2 gap-4">
        {classes.map((c) => {
          const own = marks.filter((m) => m.class_id === c.id);
          const rate = attendanceRate(own.map((m) => m.status));
          const recent = own.slice(0, 8);
          return (
            <article key={c.id} className="bg-card rounded-xl shadow-card p-5">
              <div className="flex items-start justify-between gap-3 mb-2">
                <h3 className="font-semibold text-foreground break-words">{c.name}</h3>
                <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-primary/10 text-primary whitespace-nowrap">
                  {c.level} · {CLASS_MODES[c.class_mode as keyof typeof CLASS_MODES] ?? c.class_mode}
                </span>
              </div>
              <ul className="text-sm text-muted-foreground space-y-1 mb-4">
                <li className="flex items-center gap-2"><Clock className="w-4 h-4 shrink-0" aria-hidden="true" /> {formatSchedule(c.meeting_days, c.start_time, c.end_time)}</li>
                {c.location && <li className="flex items-center gap-2 break-words"><MapPin className="w-4 h-4 shrink-0" aria-hidden="true" /> {c.location}</li>}
                {(c.starts_on || c.ends_on) && <li className="text-xs">{c.starts_on ?? "?"} → {c.ends_on ?? "open"}</li>}
              </ul>
              <div className="border-t border-border pt-3">
                <p className="flex items-center gap-2 text-sm mb-2">
                  <CalendarCheck className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span className="text-muted-foreground">My attendance:</span>
                  <span className={`font-semibold ${rate !== null && rate < LOW_ATTENDANCE ? "text-destructive" : "text-foreground"}`}>
                    {rate === null ? "not recorded yet" : `${rate}%`}
                  </span>
                </p>
                {recent.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label="Recent attendance">
                    {recent.map((m) => (
                      <li key={m.session_date} className={`text-xs rounded px-2 py-1 ${CELL[m.status]}`} title={m.note ?? undefined}>
                        {m.session_date.slice(5)} · {ATTENDANCE_LABEL[m.status]}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
