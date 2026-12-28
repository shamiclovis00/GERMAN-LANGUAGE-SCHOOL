import { useState } from "react";
import { Download, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { downloadCsv, toCsv, type CsvValue } from "@/lib/csv";
import { ATTENDANCE_LABEL, type AttendanceStatus, attendanceRate, isMissingTable } from "@/lib/classes";

type ReportKey = "admissions" | "students" | "results" | "attendance" | "certificates";

const today = () => new Date().toISOString().slice(0, 10);

async function buildReport(key: ReportKey): Promise<{ headers: string[]; rows: CsvValue[][] }> {
  if (key === "admissions") {
    // The intake column exists only once the intakes feature is set up.
    const ints = await supabase.from("intakes").select("id, name");
    const hasIntakes = !ints.error;
    const intakeName = new Map((ints.data ?? []).map((i) => [i.id, i.name]));
    const cols = "created_at, full_name, email, phone, level, preferred_time, class_mode, status, status_changed_at" + (hasIntakes ? ", intake_id" : "");
    const { data, error } = await supabase.from("registrations").select(cols).order("created_at", { ascending: false });
    if (error) throw error;
    type Row = { created_at: string; full_name: string; email: string; phone: string; level: string; preferred_time: string; class_mode: string; status: string; status_changed_at: string | null; intake_id?: string | null };
    return {
      headers: ["Registered", "Name", "Email", "Phone", "Requested level", "Preferred time", "Class type", "Status", "Status changed", ...(hasIntakes ? ["Intake"] : [])],
      rows: ((data ?? []) as unknown as Row[]).map((r) => [
        r.created_at, r.full_name, r.email, r.phone, r.level, r.preferred_time, r.class_mode, r.status, r.status_changed_at,
        ...(hasIntakes ? [r.intake_id ? intakeName.get(r.intake_id) ?? "" : ""] : []),
      ]),
    };
  }
  const [profiles, admins, regs] = await Promise.all([
    supabase.from("profiles").select("id, full_name, phone, level, requested_level, created_at"),
    supabase.from("user_roles").select("user_id").eq("role", "admin"),
    supabase.from("registrations").select("user_id, email").not("user_id", "is", null),
  ]);
  const err = profiles.error ?? admins.error ?? regs.error;
  if (err) throw err;
  const adminIds = new Set((admins.data ?? []).map((a) => a.user_id));
  const students = (profiles.data ?? []).filter((p) => !adminIds.has(p.id));
  const name = new Map(students.map((p) => [p.id, p.full_name ?? ""]));
  const email = new Map((regs.data ?? []).map((r) => [r.user_id as string, r.email]));

  if (key === "students") {
    return {
      headers: ["Name", "Email (from registration)", "Phone", "Official level", "Requested level", "Account created"],
      rows: students.map((p) => [p.full_name, email.get(p.id) ?? "", p.phone, p.level, p.requested_level, p.created_at]),
    };
  }
  if (key === "results") {
    const { data, error } = await supabase
      .from("quiz_results")
      .select("user_id, assessment_id, lesson_id, score, total, graded_on_server, completed_at")
      .order("completed_at", { ascending: false });
    if (error) throw error;
    return {
      headers: ["Completed", "Student", "Quiz", "Score", "Total", "Percent", "Marked by database"],
      rows: (data ?? [])
        .filter((r) => !adminIds.has(r.user_id))
        .map((r) => [
          r.completed_at,
          name.get(r.user_id) ?? "",
          r.assessment_id ?? r.lesson_id,
          r.score,
          r.total,
          r.total ? Math.round((r.score / r.total) * 100) : "",
          r.graded_on_server ? "yes" : "no (older)",
        ]),
    };
  }
  if (key === "attendance") {
    const [att, cls] = await Promise.all([
      supabase.from("attendance").select("class_id, student_id, session_date, status, note").order("session_date", { ascending: false }),
      supabase.from("classes").select("id, name, level"),
    ]);
    if (isMissingTable(att.error) || isMissingTable(cls.error)) throw new Error("Attendance is not set up in the database yet.");
    if (att.error ?? cls.error) throw (att.error ?? cls.error)!;
    const clsName = new Map((cls.data ?? []).map((c) => [c.id, `${c.name} (${c.level})`]));
    const rows = att.data ?? [];
    // Each student's rate within the class, repeated on their rows for easy filtering.
    const rate = new Map<string, number | null>();
    for (const r of rows) {
      const k = `${r.class_id}|${r.student_id}`;
      if (!rate.has(k)) rate.set(k, attendanceRate(rows.filter((x) => x.class_id === r.class_id && x.student_id === r.student_id).map((x) => x.status)));
    }
    return {
      headers: ["Date", "Class", "Student", "Status", "Note", "Student's rate in class (%)"],
      rows: rows
        .filter((r) => !adminIds.has(r.student_id))
        .map((r) => [r.session_date, clsName.get(r.class_id) ?? "", name.get(r.student_id) ?? "", ATTENDANCE_LABEL[r.status as AttendanceStatus] ?? r.status, r.note, rate.get(`${r.class_id}|${r.student_id}`) ?? ""]),
    };
  }
  const { data, error } = await supabase
    .from("certificates")
    .select("verification_code, full_name, level, status, issued_at, revoked_at")
    .order("issued_at", { ascending: false });
  if (error) throw error;
  return {
    headers: ["Certificate number", "Name", "Level", "Status", "Issued", "Revoked"],
    rows: (data ?? []).map((c) => [c.verification_code, c.full_name, c.level, c.status, c.issued_at, c.revoked_at]),
  };
}

const REPORTS: { key: ReportKey; title: string; desc: string }[] = [
  { key: "admissions", title: "Admissions", desc: "Every registration with requested level, class preferences and status." },
  { key: "students", title: "Students", desc: "Student accounts with official and requested levels." },
  { key: "results", title: "Academic results", desc: "Every quiz, assignment and placement result, marked by the database or older." },
  { key: "attendance", title: "Attendance", desc: "Every attendance mark by date, class and student, with each student's rate." },
  { key: "certificates", title: "Certificates", desc: "Certificate numbers, levels and status, for your verification records." },
];

export default function ReportsPanel() {
  const { toast } = useToast();
  const [busy, setBusy] = useState<ReportKey | null>(null);

  const download = async (key: ReportKey) => {
    setBusy(key);
    try {
      const { headers, rows } = await buildReport(key);
      downloadCsv(`gls-${key}-${today()}.csv`, toCsv(headers, rows));
      toast({ title: "Report downloaded", description: `${rows.length} row${rows.length === 1 ? "" : "s"}.` });
    } catch (e) {
      toast({ title: "Could not build report", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-foreground">Reports</h2>
        <p className="text-sm text-muted-foreground">Download a spreadsheet (CSV, opens in Excel or Google Sheets).</p>
      </div>
      <p className="flex gap-2 text-sm bg-amber-50 text-amber-900 border border-amber-200 rounded-lg p-3">
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        These files contain students' personal details. Keep them on your own device; do not email or share them.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        {REPORTS.map((r) => (
          <div key={r.key} className="bg-card rounded-xl shadow-card p-4 sm:p-5 flex flex-col">
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-primary" aria-hidden="true" /> {r.title}
            </h3>
            <p className="text-sm text-muted-foreground mt-1 mb-4 flex-1">{r.desc}</p>
            <Button onClick={() => download(r.key)} disabled={busy !== null} className="self-start" aria-label={`Download ${r.title} report`}>
              <Download className="w-4 h-4 mr-1" /> {busy === r.key ? "Preparing…" : "Download CSV"}
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Financial reports will appear here once payments are set up.</p>
    </div>
  );
}
