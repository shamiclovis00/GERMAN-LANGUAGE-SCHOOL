import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Check, RefreshCw, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LEVELS } from "@/lib/certificate";
import type { Tables } from "@/integrations/supabase/types";
import { placementLevel } from "@/lib/assessments";

type Profile = Tables<"profiles">;
type Student = Profile & { avg: number | null; quizzes: number; certLevels: string[]; placement: string | null };

export default function StudentsPanel({ onCertificateIssued }: { onCertificateIssued?: () => void }) {
  const { toast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [profiles, quizzes, certs] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("quiz_results").select("user_id, score, total, graded_on_server, assessment_id, completed_at").order("completed_at", { ascending: false }),
      supabase.from("certificates").select("user_id, level, status").eq("status", "issued"),
    ]);
    const error = profiles.error ?? quizzes.error ?? certs.error;
    if (error) {
      setLoadError(error.message);
      setLoading(false);
      return;
    }
    // Only server-graded results are trusted for averages and placement.
    const stats = new Map<string, { sum: number; n: number }>();
    const placement = new Map<string, string>();
    for (const q of quizzes.data ?? []) {
      if (!q.total || !q.graded_on_server) continue;
      if (q.assessment_id === "placement" && !placement.has(q.user_id)) placement.set(q.user_id, `${placementLevel(q.score, q.total)} (${q.score}/${q.total})`);
      const s = stats.get(q.user_id) ?? { sum: 0, n: 0 };
      s.sum += q.score / q.total;
      s.n += 1;
      stats.set(q.user_id, s);
    }
    setStudents(
      (profiles.data ?? []).map((p) => {
        const s = stats.get(p.id);
        return {
          ...p,
          avg: s ? Math.round((s.sum / s.n) * 100) : null,
          quizzes: s?.n ?? 0,
          certLevels: (certs.data ?? []).filter((c) => c.user_id === p.id).map((c) => c.level),
          placement: placement.get(p.id) ?? null,
        };
      }),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setLevel = async (s: Student, level: string) => {
    if (level === s.level) return;
    setBusy(s.id);
    const { data, error } = await supabase.from("profiles").update({ level }).eq("id", s.id).select();
    setBusy(null);
    if (error || !data?.length) {
      toast({ title: "Could not change level", description: error?.message ?? "The change was not saved.", variant: "destructive" });
      return;
    }
    setStudents((prev) => prev.map((p) => (p.id === s.id ? { ...p, ...data[0] } : p)));
    toast({ title: "Level updated", description: `${s.full_name || "Student"} is now ${level}.` });
  };

  const issue = async (s: Student) => {
    const level = s.level ?? "A1";
    setBusy(s.id);
    const { data, error } = await supabase.rpc("issue_certificate", { _student: s.id, _level: level });
    setBusy(null);
    if (error || !data) {
      toast({ title: "Could not issue certificate", description: error?.message ?? "Unknown error", variant: "destructive" });
      return;
    }
    setStudents((prev) => prev.map((p) => (p.id === s.id ? { ...p, certLevels: [...new Set([...p.certLevels, level])] } : p)));
    toast({ title: "Certificate issued", description: `${level} certificate No. ${data.verification_code}` });
    onCertificateIssued?.();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? students.filter((s) => `${s.full_name} ${s.phone ?? ""}`.toLowerCase().includes(q)) : students;
  }, [students, query]);

  const levelPicker = (s: Student, className = "") => (
    <Select value={s.level ?? "A1"} onValueChange={(v) => setLevel(s, v)} disabled={busy === s.id}>
      <SelectTrigger className={`h-9 ${className}`} aria-label={`Official level for ${s.full_name || "student"}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LEVELS.map((l) => (
          <SelectItem key={l} value={l}>{l}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const requested = (s: Student) =>
    s.requested_level && s.requested_level !== s.level ? (
      <Button size="sm" variant="outline" className="h-8" disabled={busy === s.id} onClick={() => setLevel(s, s.requested_level!)}>
        <Check className="w-3.5 h-3.5 mr-1" /> Approve {s.requested_level}
      </Button>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  const certButton = (s: Student, className = "") => {
    const has = s.certLevels.includes(s.level ?? "A1");
    return (
      <Button size="sm" className={`h-8 bg-secondary text-secondary-foreground hover:bg-secondary/90 ${className}`} disabled={busy === s.id || has || !s.full_name?.trim()} onClick={() => issue(s)}
        title={!s.full_name?.trim() ? "Student has no name on their profile" : undefined}>
        <Award className="w-3.5 h-3.5 mr-1" /> {has ? `${s.level ?? "A1"} issued` : `Issue ${s.level ?? "A1"}`}
      </Button>
    );
  };

  const score = (s: Student) => (s.avg === null ? "—" : `${s.avg}% (${s.quizzes})`);

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
        <div className="relative sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or phone" className="pl-9" aria-label="Search students" />
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="self-end sm:self-auto">
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="bg-card rounded-xl shadow-card overflow-hidden">
        {loadError ? (
          <div className="p-8 text-center">
            <p className="text-destructive font-medium mb-3">Could not load students: {loadError}</p>
            <Button onClick={load}>Try again</Button>
          </div>
        ) : loading && students.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">Loading students…</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">{students.length ? "No students match your search." : "No student accounts yet."}</p>
        ) : (
          <>
            <ul className="md:hidden divide-y divide-border">
              {filtered.map((s) => (
                <li key={s.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{s.full_name || "(no name)"}</p>
                      {s.phone && <a href={`tel:${s.phone}`} className="text-sm text-muted-foreground">{s.phone}</a>}
                    </div>
                    <span className="text-sm text-muted-foreground text-right">
                      Avg {score(s)}
                      {s.placement && <span className="block text-xs">Placement {s.placement}</span>}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Official level</p>
                      {levelPicker(s, "w-full")}
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Requested</p>
                      {requested(s)}
                    </div>
                  </div>
                  {certButton(s, "w-full")}
                </li>
              ))}
            </ul>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Avg score (quizzes)</TableHead>
                    <TableHead>Placement test</TableHead>
                    <TableHead className="w-[110px]">Official level</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead>Certificate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.full_name || "(no name)"}</TableCell>
                      <TableCell className="text-muted-foreground">{s.phone || "—"}</TableCell>
                      <TableCell>{score(s)}</TableCell>
                      <TableCell className="text-muted-foreground">{s.placement ?? "—"}</TableCell>
                      <TableCell>{levelPicker(s)}</TableCell>
                      <TableCell>{requested(s)}</TableCell>
                      <TableCell>{certButton(s)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
