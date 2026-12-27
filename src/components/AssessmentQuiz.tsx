import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AssessmentQuestion, AssessmentResult } from "@/lib/assessments";

interface Props {
  questions: AssessmentQuestion[];
  onSubmit: (answers: (number | null)[]) => Promise<AssessmentResult>;
  /** compact = inside the lessons page; full = assignment / placement test pages */
  variant?: "compact" | "full";
  submitLabel?: string;
  /** Extra content shown above the answer review once graded. */
  renderResult?: (result: AssessmentResult) => ReactNode;
  onError?: (message: string) => void;
}

/**
 * Answer every question, then the SERVER grades the attempt. Correct answers
 * are only known (and shown) after submitting.
 */
export default function AssessmentQuiz({ questions, onSubmit, variant = "full", submitLabel = "Submit answers", renderResult, onError }: Props) {
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const compact = variant === "compact";
  const total = questions.length;
  const q = questions[current];
  const last = current === total - 1;

  const choose = (idx: number) => setAnswers((prev) => prev.map((a, i) => (i === current ? idx : a)));

  const submit = async () => {
    setSubmitting(true);
    try {
      setResult(await onSubmit(answers));
    } catch (e) {
      onError?.(e instanceof Error ? e.message : "Could not submit your answers");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const pct = result.total ? Math.round((result.score / result.total) * 100) : 0;
    return (
      <div className={compact ? "bg-muted rounded-xl p-6 mt-4" : "bg-card rounded-xl p-6 sm:p-8 shadow-card"}>
        <div className="text-center mb-6">
          <p className="text-sm text-muted-foreground mb-1">Your score</p>
          <p className={`font-display text-3xl font-bold ${pct >= 70 ? "text-green-600" : "text-accent"}`}>
            {result.score}/{result.total} ({pct}%)
          </p>
        </div>
        {renderResult?.(result)}
        <details className="mt-6 group" open={compact}>
          <summary className="cursor-pointer text-sm font-semibold text-primary select-none">Review answers</summary>
          <ol className="mt-4 space-y-3">
            {questions.map((qq, i) => {
              const ok = answers[i] === result.correct[i];
              return (
                <li key={qq.position} className="rounded-lg border border-border bg-background p-3 text-sm">
                  <p className="font-medium text-foreground flex gap-2">
                    {ok ? <CheckCircle className="w-4 h-4 text-green-600 shrink-0 mt-0.5" aria-label="Correct" /> : <XCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" aria-label="Incorrect" />}
                    <span>{i + 1}. {qq.prompt}</span>
                  </p>
                  {!ok && (
                    <p className="mt-1 pl-6 text-muted-foreground">
                      Your answer: <span className="text-red-700">{answers[i] === null ? "—" : qq.options[answers[i]!]}</span>
                    </p>
                  )}
                  <p className="pl-6 text-muted-foreground">
                    Correct: <span className="text-green-700 font-medium">{qq.options[result.correct[i]]}</span>
                  </p>
                </li>
              );
            })}
          </ol>
        </details>
      </div>
    );
  }

  if (!q) return null;

  return (
    <div className={compact ? "bg-muted rounded-xl p-6 mt-4" : ""}>
      {!compact && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
            <span>Question {current + 1} of {total}</span>
            {q.level && <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full font-semibold">{q.level} Level</span>}
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={current + 1}>
            <motion.div className="h-full bg-primary rounded-full" initial={false} animate={{ width: `${((current + 1) / total) * 100}%` }} transition={{ duration: 0.3 }} />
          </div>
        </div>
      )}

      <motion.div key={current} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className={compact ? "" : "bg-card rounded-xl p-6 sm:p-8 shadow-card"}>
        {compact && <h4 className="font-display font-bold text-foreground mb-3">Quiz: Question {current + 1}/{total}</h4>}
        <h3 className={compact ? "text-foreground font-medium mb-4" : "font-display text-lg sm:text-xl font-bold text-foreground mb-6"}>{q.prompt}</h3>
        <div className={compact ? "grid grid-cols-1 gap-2" : "space-y-3"} role="radiogroup" aria-label={`Answers for question ${current + 1}`}>
          {q.options.map((opt, idx) => {
            const on = answers[current] === idx;
            return (
              <button
                key={idx}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose(idx)}
                className={`w-full ${compact ? "p-3 text-sm" : "p-4"} rounded-lg text-left font-medium transition-colors flex items-center gap-3 border ${
                  on ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary" : "border-border bg-card text-foreground hover:bg-primary/5 hover:border-primary/30"
                }`}
              >
                <span className={`${compact ? "w-6 h-6 text-xs" : "w-8 h-8 text-sm"} rounded-full border-2 flex items-center justify-center font-bold shrink-0 ${on ? "border-primary bg-primary text-primary-foreground" : "border-current"}`}>
                  {String.fromCharCode(65 + idx)}
                </span>
                {opt}
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex gap-3">
          {current > 0 && (
            <Button type="button" variant="outline" onClick={() => setCurrent((c) => c - 1)} size={compact ? "sm" : "lg"}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Back
            </Button>
          )}
          {last ? (
            <Button type="button" onClick={submit} disabled={submitting || answers.some((a) => a === null)} className="flex-1 font-bold" size={compact ? "sm" : "lg"}>
              {submitting ? "Checking…" : submitLabel}
            </Button>
          ) : (
            <Button type="button" onClick={() => setCurrent((c) => c + 1)} disabled={answers[current] === null} className="flex-1 font-bold" size={compact ? "sm" : "lg"}>
              Next Question <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          )}
        </div>
        {last && answers.some((a) => a === null) && (
          <p className="mt-2 text-xs text-muted-foreground">Answer every question to submit. Use Back to review.</p>
        )}
      </motion.div>
    </div>
  );
}
