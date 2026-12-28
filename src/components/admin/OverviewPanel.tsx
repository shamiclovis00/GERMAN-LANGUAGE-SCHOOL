import { useCallback, useEffect, useState } from "react";
import { Award, CalendarCheck, CalendarDays, ClipboardList, GraduationCap, MessageCircle, RefreshCw, School, Users, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { upcomingIntake } from "@/config/site";
import { attendanceRate, isMissingTable, kigaliToday } from "@/lib/classes";
import { formatIntakeDate } from "@/lib/intakes";

type Tab = "admissions" | "intakes" | "students" | "classes" | "attendance" | "learning" | "certificates" | "messages" | "reports";

interface Activity {
  at: string;
  kind: "registration" | "result" | "message" | "certificate";
  text: string;
}

interface Stats {
  students: number | null;
  pending: number | null;
  awaitingCertificates: number | null;
  resultsThisWeek: number | null;
  activeClasses: number | null;
  attendance30: number | null;
  classesReady: boolean;
}

const KIND_STYLE: Record<Activity["kind"], string> = {
  registration: "bg-blue-100 text-blue-800",
  result: "bg-emerald-100 text-emerald-800",
  message: "bg-amber-100 text-amber-800",
  certificate: "bg-purple-100 text-purple-800",
};
const KIND_LABEL: Record<Activity["kind"], string> = {
  registration: "Registration",
  result: "Quiz result",
  message: "Message",
  certificate: "Certificate",
};

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function OverviewPanel({ unread, onOpen }: { unread: number; onOpen: (tab: Tab) => void }) {
  const [stats, setStats] = useState<Stats>({ students: null, pending: null, awaitingCertificates: null, resultsThisWeek: null, activeClasses: null, attendance30: null, classesReady: true });
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dbIntake, setDbIntake] = useState<{ ready: boolean; label: string | null }>({ ready: false, label: null });
  const intake = dbIntake.ready ? dbIntake.label : upcomingIntake();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const monthAgo = kigaliToday(new Date(Date.now() - 30 * 864e5));
    const [profiles, admins, pending, unverified, weekResults, regs, results, messages, certs] = await Promise.all([
      supabase.from("profiles").select("id, full_name"),
      supabase.from("user_roles").select("user_id").eq("role", "admin"),
      supabase.from("registrations").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase.from("certificates").select("id", { count: "exact", head: true }).eq("status", "unverified"),
      supabase.from("quiz_results").select("id", { count: "exact", head: true }).eq("graded_on_server", true).gte("completed_at", weekAgo),
      supabase.from("registrations").select("full_name, level, created_at").order("created_at", { ascending: false }).limit(5),
      supabase.from("quiz_results").select("user_id, score, total, completed_at, assessment_id, graded_on_server").order("completed_at", { ascending: false }).limit(5),
      supabase.from("chat_messages").select("user_id, created_at, is_admin").eq("is_admin", false).order("created_at", { ascending: false }).limit(5),
      supabase.from("certificates").select("full_name, level, status, issued_at").order("issued_at", { ascending: false }).limit(5),
    ]);
    // Classes/attendance are optional until their database update is applied.
    const [activeClasses, recentAttendance] = await Promise.all([
      supabase.from("classes").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("attendance").select("status").gte("session_date", monthAgo),
    ]);
    const classesReady = !isMissingTable(activeClasses.error) && !isMissingTable(recentAttendance.error);
    // Next open intake set by the admin (falls back to the fixed date in config if intakes aren't set up).
    const today = kigaliToday();
    const nextIntake = await supabase.from("intakes").select("name, starts_on, registration_closes_on").eq("status", "open").gte("starts_on", today).order("starts_on").limit(5);
    if (!isMissingTable(nextIntake.error) && !nextIntake.error) {
      const live = (nextIntake.data ?? []).find((i) => !i.registration_closes_on || i.registration_closes_on >= today);
      setDbIntake({ ready: true, label: live ? `${live.name} · ${formatIntakeDate(live.starts_on)}` : null });
    }
    const firstError = [profiles, admins, pending, unverified, weekResults, regs, results, messages, certs].find((r) => r.error)?.error;
    if (firstError) setError(firstError.message);

    const adminIds = new Set((admins.data ?? []).map((a) => a.user_id));
    const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name?.trim() || "A student"]));
    setStats({
      students: profiles.data ? profiles.data.filter((p) => !adminIds.has(p.id)).length : null,
      pending: pending.count ?? null,
      awaitingCertificates: unverified.count ?? null,
      resultsThisWeek: weekResults.count ?? null,
      activeClasses: classesReady ? activeClasses.count ?? null : null,
      attendance30: classesReady && recentAttendance.data ? attendanceRate(recentAttendance.data.map((a) => a.status)) : null,
      classesReady,
    });

    const items: Activity[] = [
      ...(regs.data ?? []).map((r) => ({ at: r.created_at, kind: "registration" as const, text: `${r.full_name} registered for ${r.level}` })),
      ...(results.data ?? []).map((r) => ({
        at: r.completed_at,
        kind: "result" as const,
        text: `${names.get(r.user_id) ?? "A student"} scored ${r.score}/${r.total}${r.graded_on_server ? "" : " (older, not verified)"}`,
      })),
      ...(messages.data ?? []).map((m) => ({ at: m.created_at, kind: "message" as const, text: `${names.get(m.user_id) ?? "A student"} sent a message` })),
      ...(certs.data ?? []).map((c) => ({ at: c.issued_at, kind: "certificate" as const, text: `${c.level} certificate for ${c.full_name} (${c.status})` })),
    ];
    setActivity(items.filter((a) => a.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const show = (n: number | null) => (loading ? "…" : n === null ? "—" : String(n));
  const cards: { label: string; value: string; icon: typeof Users; tab?: Tab; hint: string; highlight?: boolean }[] = [
    { label: "Students", value: show(stats.students), icon: Users, tab: "students", hint: "Accounts, excluding admins" },
    { label: "Pending registrations", value: show(stats.pending), icon: ClipboardList, tab: "admissions", hint: "Waiting for your decision", highlight: !!stats.pending },
    { label: "Unread messages", value: String(unread), icon: MessageCircle, tab: "messages", hint: "Live chat", highlight: unread > 0 },
    { label: "Certificates to review", value: show(stats.awaitingCertificates), icon: Award, tab: "certificates", hint: "Older, not yet approved", highlight: !!stats.awaitingCertificates },
    ...(stats.classesReady
      ? [
          { label: "Active classes", value: show(stats.activeClasses), icon: School, tab: "classes" as Tab, hint: "Groups running now" },
          {
            label: "Attendance (30 days)",
            value: loading ? "…" : stats.attendance30 === null ? "—" : `${stats.attendance30}%`,
            icon: CalendarCheck,
            tab: "attendance" as Tab,
            hint: stats.attendance30 === null ? "Nothing recorded yet" : "Present or late; excused left out",
            highlight: stats.attendance30 !== null && stats.attendance30 < 75,
          },
        ]
      : []),
    { label: "Quiz results this week", value: show(stats.resultsThisWeek), icon: GraduationCap, tab: "learning", hint: "Marked by the database" },
    {
      label: "Next intake",
      value: intake ?? "Not set",
      icon: CalendarDays,
      ...(dbIntake.ready ? { tab: "intakes" as Tab } : {}),
      hint: intake ? "Announced on the website" : dbIntake.ready ? "Open an intake in the Intakes tab" : "Set in site settings (code) for now",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-foreground">Today at a glance</h2>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">Some figures could not be loaded: {error}</p>
      )}

      <div className={`grid grid-cols-2 ${cards.length === 8 ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-3 sm:gap-4`}>
        {cards.map((c) => {
          const body = (
            <>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs sm:text-sm font-medium text-muted-foreground">{c.label}</span>
                <c.icon className={`w-4 h-4 sm:w-5 sm:h-5 ${c.highlight ? "text-accent" : "text-primary"}`} aria-hidden="true" />
              </div>
              <p className={`font-display text-2xl sm:text-3xl font-bold ${c.highlight ? "text-accent" : "text-foreground"}`}>{c.value}</p>
              <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">{c.hint}</p>
            </>
          );
          return c.tab ? (
            <button
              key={c.label}
              type="button"
              onClick={() => onOpen(c.tab!)}
              className="text-left bg-card rounded-xl shadow-card p-4 sm:p-5 hover:shadow-elevated transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`${c.label}: ${c.value}. Open`}
            >
              {body}
            </button>
          ) : (
            <div key={c.label} className="bg-card rounded-xl shadow-card p-4 sm:p-5">{body}</div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-card rounded-xl shadow-card p-4 sm:p-5">
          <h3 className="font-semibold text-foreground mb-3">Recent activity</h3>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {activity.map((a, i) => (
                <li key={i} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${KIND_STYLE[a.kind]}`}>{KIND_LABEL[a.kind]}</span>
                  <span className="text-foreground flex-1 min-w-0 break-words">{a.text}</span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">{formatWhen(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-card rounded-xl shadow-card p-4 sm:p-5">
          <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-muted-foreground" aria-hidden="true" /> Not set up yet
          </h3>
          <p className="text-sm text-muted-foreground mb-3">
            These need new database tables, which will be added only with your approval:
          </p>
          <ul className="text-sm text-foreground space-y-1.5 list-disc pl-5">
            {!stats.classesReady && (
              <>
                <li>Classes and schedules</li>
                <li>Attendance</li>
              </>
            )}
            <li>Payments and balances</li>
            <li>Announcements</li>
            {!dbIntake.ready && <li>Intakes, fees and dates</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
