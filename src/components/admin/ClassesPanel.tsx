import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, MapPin, Pencil, Plus, RefreshCw, UserMinus, UserPlus, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CLASS_MODES, type ClassRow, LEVELS, WEEKDAYS, formatSchedule, hhmm, isMissingTable } from "@/lib/classes";
import SetupNotice from "@/components/admin/SetupNotice";

interface Enrollment {
  id: string;
  class_id: string;
  student_id: string;
  status: string;
  enrolled_at: string;
  left_at: string | null;
}
interface StudentLite {
  id: string;
  full_name: string | null;
  level: string | null;
}

type Draft = {
  id?: string;
  name: string;
  level: string;
  class_mode: string;
  meeting_days: number[];
  start_time: string;
  end_time: string;
  starts_on: string;
  ends_on: string;
  location: string;
  notes: string;
};
const emptyDraft = (): Draft => ({
  name: "",
  level: "A1",
  class_mode: "inperson",
  meeting_days: [],
  start_time: "",
  end_time: "",
  starts_on: "",
  ends_on: "",
  location: "",
  notes: "",
});

const STATUS_FILTERS = ["active", "completed", "archived", "all"] as const;
const statusStyle: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100",
  completed: "bg-blue-100 text-blue-800 hover:bg-blue-100",
  archived: "bg-muted text-muted-foreground hover:bg-muted",
};

const displayName = (s?: StudentLite) => s?.full_name?.trim() || "Unnamed student";

/** Validates a draft; returns an error message or null. */
function validateDraft(d: Draft): string | null {
  if (!d.name.trim()) return "Give the class a name.";
  if (d.name.trim().length > 120) return "The name is too long (120 characters at most).";
  if (d.start_time && d.end_time && d.end_time <= d.start_time) return "The end time must be after the start time.";
  if (d.starts_on && d.ends_on && d.ends_on < d.starts_on) return "The end date must be on or after the start date.";
  return null;
}

export default function ClassesPanel({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [students, setStudents] = useState<StudentLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [filter, setFilter] = useState<(typeof STATUS_FILTERS)[number]>("active");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [openRoster, setOpenRoster] = useState<string | null>(null);
  const [toAdd, setToAdd] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [c, e, p, r] = await Promise.all([
      supabase.from("classes").select("*").order("created_at", { ascending: false }),
      supabase.from("class_enrollments").select("id, class_id, student_id, status, enrolled_at, left_at"),
      supabase.from("profiles").select("id, full_name, level").order("full_name"),
      supabase.from("user_roles").select("user_id").eq("role", "admin"),
    ]);
    if (isMissingTable(c.error) || isMissingTable(e.error)) {
      setNotSetUp(true);
      setLoading(false);
      return;
    }
    setNotSetUp(false);
    const err = c.error ?? e.error ?? p.error ?? r.error;
    if (err) setError(err.message);
    const admins = new Set((r.data ?? []).map((x) => x.user_id));
    setClasses((c.data as ClassRow[]) ?? []);
    setEnrollments((e.data as Enrollment[]) ?? []);
    setStudents(((p.data as StudentLite[]) ?? []).filter((s) => !admins.has(s.id)));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const shown = filter === "all" ? classes : classes.filter((c) => c.status === filter);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of classes) m[c.status] = (m[c.status] ?? 0) + 1;
    return m;
  }, [classes]);

  const save = async () => {
    if (!draft) return;
    const problem = validateDraft(draft);
    if (problem) {
      toast({ title: "Check the form", description: problem, variant: "destructive" });
      return;
    }
    setSaving(true);
    const row = {
      name: draft.name.trim(),
      level: draft.level,
      class_mode: draft.class_mode,
      meeting_days: [...draft.meeting_days].sort((a, b) => a - b),
      start_time: draft.start_time || null,
      end_time: draft.end_time || null,
      starts_on: draft.starts_on || null,
      ends_on: draft.ends_on || null,
      location: draft.location.trim() || null,
      notes: draft.notes.trim() || null,
    };
    const res = draft.id
      ? await supabase.from("classes").update(row).eq("id", draft.id).select("id")
      : await supabase.from("classes").insert(row).select("id");
    setSaving(false);
    if (res.error || !res.data?.length) {
      toast({ title: "Could not save the class", description: res.error?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: draft.id ? "Class updated" : "Class created", description: row.name });
    setDraft(null);
    await load();
    onChanged?.();
  };

  const setStatus = async (c: ClassRow, status: string) => {
    if (status === c.status) return;
    setBusy(c.id);
    const { data, error: err } = await supabase.from("classes").update({ status }).eq("id", c.id).select("id");
    setBusy(null);
    if (err || !data?.length) {
      toast({ title: "Could not change status", description: err?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: `Class marked ${status}`, description: c.name });
    await load();
    onChanged?.();
  };

  const enrol = async (c: ClassRow, studentId: string) => {
    if (!studentId) return;
    setBusy(c.id);
    const existing = enrollments.find((e) => e.class_id === c.id && e.student_id === studentId);
    const res = existing
      ? await supabase.from("class_enrollments").update({ status: "active" }).eq("id", existing.id).select("id")
      : await supabase.from("class_enrollments").insert({ class_id: c.id, student_id: studentId }).select("id");
    setBusy(null);
    if (res.error || !res.data?.length) {
      toast({ title: "Could not add the student", description: res.error?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    const s = studentById.get(studentId);
    const mismatch = s?.level && s.level !== c.level ? ` Note: their official level is ${s.level}; this class is ${c.level}.` : "";
    toast({ title: "Student added", description: `${displayName(s)} → ${c.name}.${mismatch}` });
    setToAdd((m) => ({ ...m, [c.id]: "" }));
    await load();
    onChanged?.();
  };

  const markLeft = async (c: ClassRow, e: Enrollment) => {
    setBusy(e.id);
    const { data, error: err } = await supabase.from("class_enrollments").update({ status: "left" }).eq("id", e.id).select("id");
    setBusy(null);
    if (err || !data?.length) {
      toast({ title: "Could not update", description: err?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: "Marked as left", description: `${displayName(studentById.get(e.student_id))} — attendance history is kept.` });
    await load();
    onChanged?.();
  };

  if (notSetUp) return <SetupNotice feature="Classes" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">Classes</h2>
          <p className="text-sm text-muted-foreground">Your groups, their schedules and who is in each.</p>
        </div>
        <div className="flex gap-2 self-end sm:self-auto">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button size="sm" onClick={() => setDraft(emptyDraft())}>
            <Plus className="w-4 h-4 mr-1" /> New class
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">Could not load everything: {error}</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter classes by status">
        {STATUS_FILTERS.map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize" aria-pressed={filter === f}>
            {f} {f !== "all" ? `(${counts[f] ?? 0})` : `(${classes.length})`}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="bg-card rounded-xl shadow-card p-6 text-center">
          <p className="text-foreground font-medium mb-1">{classes.length === 0 ? "No classes yet" : `No ${filter} classes`}</p>
          <p className="text-sm text-muted-foreground mb-4">
            {classes.length === 0 ? "Create your first class, then add students to it." : "Choose another filter to see other classes."}
          </p>
          {classes.length === 0 && (
            <Button onClick={() => setDraft(emptyDraft())}>
              <Plus className="w-4 h-4 mr-1" /> New class
            </Button>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {shown.map((c) => {
            const roster = enrollments.filter((e) => e.class_id === c.id);
            const active = roster.filter((e) => e.status === "active");
            const past = roster.filter((e) => e.status === "left");
            const available = students.filter((s) => !active.some((e) => e.student_id === s.id));
            const isOpen = openRoster === c.id;
            return (
              <article key={c.id} className="bg-card rounded-xl shadow-card p-4 sm:p-5" aria-label={`Class ${c.name}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-foreground break-words">{c.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <Badge variant="secondary">{c.level}</Badge>
                      <Badge variant="outline">{CLASS_MODES[c.class_mode as keyof typeof CLASS_MODES] ?? c.class_mode}</Badge>
                      <Badge className={`capitalize ${statusStyle[c.status] ?? ""}`}>{c.status}</Badge>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit ${c.name}`}
                    onClick={() =>
                      setDraft({
                        id: c.id,
                        name: c.name,
                        level: c.level,
                        class_mode: c.class_mode,
                        meeting_days: c.meeting_days ?? [],
                        start_time: hhmm(c.start_time),
                        end_time: hhmm(c.end_time),
                        starts_on: c.starts_on ?? "",
                        ends_on: c.ends_on ?? "",
                        location: c.location ?? "",
                        notes: c.notes ?? "",
                      })
                    }
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                </div>
                <ul className="text-sm text-muted-foreground space-y-1 mb-3">
                  <li className="flex items-center gap-2"><Clock className="w-4 h-4 shrink-0" aria-hidden="true" /> {formatSchedule(c.meeting_days, c.start_time, c.end_time)}</li>
                  {(c.starts_on || c.ends_on) && (
                    <li className="flex items-center gap-2"><CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" /> {c.starts_on ?? "?"} → {c.ends_on ?? "open"}</li>
                  )}
                  {c.location && <li className="flex items-center gap-2 break-words"><MapPin className="w-4 h-4 shrink-0" aria-hidden="true" /> {c.location}</li>}
                  <li className="flex items-center gap-2"><Users className="w-4 h-4 shrink-0" aria-hidden="true" /> {active.length} student{active.length === 1 ? "" : "s"}</li>
                </ul>
                {c.notes && <p className="text-xs text-muted-foreground mb-3 whitespace-pre-line break-words">{c.notes}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setOpenRoster(isOpen ? null : c.id)} aria-expanded={isOpen}>
                    <Users className="w-4 h-4 mr-1" /> {isOpen ? "Hide students" : "Students"}
                  </Button>
                  <Select value={c.status} onValueChange={(v) => setStatus(c, v)} disabled={busy === c.id}>
                    <SelectTrigger className="w-36 h-9" aria-label={`Change status for ${c.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {isOpen && (
                  <div className="mt-4 border-t border-border pt-3 space-y-3">
                    {active.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No students in this class yet.</p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {active.map((e) => {
                          const s = studentById.get(e.student_id);
                          return (
                            <li key={e.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                              <span className="min-w-0 break-words">
                                {displayName(s)}
                                {s?.level && <span className="text-xs text-muted-foreground"> · {s.level}</span>}
                              </span>
                              <Button size="sm" variant="ghost" disabled={busy === e.id} onClick={() => markLeft(c, e)} aria-label={`Mark ${displayName(s)} as left`}>
                                <UserMinus className="w-4 h-4 mr-1" /> Left
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {c.status === "active" && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Select value={toAdd[c.id] ?? ""} onValueChange={(v) => setToAdd((m) => ({ ...m, [c.id]: v }))}>
                          <SelectTrigger className="sm:flex-1" aria-label={`Choose a student to add to ${c.name}`}>
                            <SelectValue placeholder={available.length ? "Choose a student…" : "All students are in this class"} />
                          </SelectTrigger>
                          <SelectContent>
                            {available.map((s) => (
                              <SelectItem key={s.id} value={s.id}>
                                {displayName(s)}{s.level ? ` (${s.level})` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button size="sm" onClick={() => enrol(c, toAdd[c.id] ?? "")} disabled={!toAdd[c.id] || busy === c.id}>
                          <UserPlus className="w-4 h-4 mr-1" /> Add
                        </Button>
                      </div>
                    )}
                    {past.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Left: {past.map((e) => displayName(studentById.get(e.student_id))).join(", ")}. Choose them above to re-enrol.
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit class" : "New class"}</DialogTitle>
            <DialogDescription>Students see the name, level, days, times and place of classes they are in.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="class-name">Name</Label>
                <Input id="class-name" value={draft.name} maxLength={120} placeholder="e.g. A1 Morning group" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="class-level">Level</Label>
                  <Select value={draft.level} onValueChange={(v) => setDraft({ ...draft, level: v })}>
                    <SelectTrigger id="class-level"><SelectValue /></SelectTrigger>
                    <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="class-mode">Class type</Label>
                  <Select value={draft.class_mode} onValueChange={(v) => setDraft({ ...draft, class_mode: v })}>
                    <SelectTrigger id="class-mode"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(CLASS_MODES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <fieldset>
                <legend className="text-sm font-medium mb-1.5">Days</legend>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((d) => {
                    const on = draft.meeting_days.includes(d.n);
                    return (
                      <Button
                        key={d.n}
                        type="button"
                        size="sm"
                        variant={on ? "default" : "outline"}
                        aria-pressed={on}
                        aria-label={d.long}
                        onClick={() => setDraft({ ...draft, meeting_days: on ? draft.meeting_days.filter((x) => x !== d.n) : [...draft.meeting_days, d.n] })}
                      >
                        {d.short}
                      </Button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="class-start">Starts at</Label>
                  <Input id="class-start" type="time" value={draft.start_time} onChange={(e) => setDraft({ ...draft, start_time: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="class-end">Ends at</Label>
                  <Input id="class-end" type="time" value={draft.end_time} onChange={(e) => setDraft({ ...draft, end_time: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="class-from">First day</Label>
                  <Input id="class-from" type="date" value={draft.starts_on} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="class-to">Last day</Label>
                  <Input id="class-to" type="date" value={draft.ends_on} onChange={(e) => setDraft({ ...draft, ends_on: e.target.value })} />
                </div>
              </div>
              <div>
                <Label htmlFor="class-location">Place or meeting link</Label>
                <Input id="class-location" value={draft.location} maxLength={200} placeholder="e.g. Classroom 1, Kabeza" onChange={(e) => setDraft({ ...draft, location: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="class-notes">Notes (private: students never see these)</Label>
                <Textarea id="class-notes" value={draft.notes} maxLength={2000} rows={3} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : draft?.id ? "Save changes" : "Create class"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
