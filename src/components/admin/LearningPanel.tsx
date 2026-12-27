import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

interface Assessment {
  id: string;
  kind: string;
  level: string | null;
  slot: number | null;
  title: string;
}
interface Question {
  assessment_id: string;
  position: number;
  prompt: string;
  options: unknown;
  correct_index: number;
  level: string | null;
}
interface Result {
  assessment_id: string | null;
  score: number;
  total: number;
  graded_on_server: boolean;
}

const GROUPS: { kind: string; title: string; note: string }[] = [
  { kind: "lesson", title: "Lesson quizzes", note: "Practice quizzes under each video lesson. Students can retake them." },
  { kind: "assignment", title: "Weekly assignments", note: "One attempt per week, at the student's official level. 80% or more suggests readiness for the next level; you decide." },
  { kind: "placement", title: "Placement test", note: "Suggests a starting level. Students only request a level; you set the official one." },
];

export default function LearningPanel() {
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [a, q, r] = await Promise.all([
      supabase.from("assessments").select("id, kind, level, slot, title").order("id"),
      supabase.from("assessment_questions").select("assessment_id, position, prompt, options, correct_index, level").order("position"),
      supabase.from("quiz_results").select("assessment_id, score, total, graded_on_server").eq("graded_on_server", true),
    ]);
    const err = a.error ?? q.error ?? r.error;
    if (err) setError(err.message);
    setAssessments((a.data as Assessment[]) ?? []);
    setQuestions((q.data as Question[]) ?? []);
    setResults((r.data as Result[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const statsFor = useMemo(() => {
    const m = new Map<string, { attempts: number; avg: number | null }>();
    for (const a of assessments) {
      const rs = results.filter((r) => r.assessment_id === a.id && r.total > 0);
      m.set(a.id, { attempts: rs.length, avg: rs.length ? Math.round((rs.reduce((s, r) => s + r.score / r.total, 0) / rs.length) * 100) : null });
    }
    return m;
  }, [assessments, results]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">Quizzes and assignments</h2>
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading…" : `${assessments.length} quizzes · ${questions.length} questions · ${results.length} results marked by the database`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="self-end sm:self-auto">
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">Could not load quizzes: {error}</p>}
      <p className="text-xs text-muted-foreground">
        Correct answers are shown here for you only; students never receive them before submitting. Editing questions in
        the dashboard is planned for a later phase.
      </p>

      {GROUPS.map((g) => {
        const list = assessments.filter((a) => a.kind === g.kind);
        if (!loading && list.length === 0) return null;
        return (
          <section key={g.kind} className="bg-card rounded-xl shadow-card p-4 sm:p-5" aria-labelledby={`group-${g.kind}`}>
            <h3 id={`group-${g.kind}`} className="font-semibold text-foreground">{g.title}</h3>
            <p className="text-xs text-muted-foreground mb-3">{g.note}</p>
            <ul className="divide-y divide-border">
              {list.map((a) => {
                const qs = questions.filter((q) => q.assessment_id === a.id);
                const s = statsFor.get(a.id);
                const isOpen = open === a.id;
                return (
                  <li key={a.id} className="py-2">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : a.id)}
                      aria-expanded={isOpen}
                      className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 text-left py-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                      <span className="font-medium text-foreground flex-1 min-w-0 break-words">{a.title}</span>
                      {a.level && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-primary/10 text-primary">{a.level}</span>}
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {qs.length} questions · {s?.attempts ?? 0} attempts{s?.avg !== null && s?.avg !== undefined ? ` · avg ${s.avg}%` : ""}
                      </span>
                    </button>
                    {isOpen && (
                      <ol className="mt-2 ml-6 space-y-3 list-decimal">
                        {qs.map((q) => {
                          const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
                          return (
                            <li key={q.position} className="text-sm">
                              <p className="text-foreground mb-1">{q.prompt}</p>
                              <ul className="grid sm:grid-cols-2 gap-1">
                                {opts.map((o, i) => (
                                  <li
                                    key={i}
                                    className={`rounded px-2 py-1 text-xs ${i === q.correct_index ? "bg-emerald-100 text-emerald-900 font-semibold" : "bg-muted text-muted-foreground"}`}
                                  >
                                    {i === q.correct_index && <CheckCircle2 className="inline w-3.5 h-3.5 mr-1 -mt-0.5" aria-hidden="true" />}
                                    {o}
                                    {i === q.correct_index && <span className="sr-only"> (correct answer)</span>}
                                  </li>
                                ))}
                              </ul>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
