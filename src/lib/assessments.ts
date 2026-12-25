import { supabase } from "@/integrations/supabase/client";

/** A question as served by the database: never includes the correct answer. */
export interface AssessmentQuestion {
  position: number;
  prompt: string;
  options: string[];
  level?: string | null;
}

/** Returned by the server after grading. `correct` is revealed only now. */
export interface AssessmentResult {
  score: number;
  total: number;
  correct: number[];
  recommendedLevel: string | null;
  qualifiesFor: string | null;
}

export interface WeeklyAssignment {
  assessmentId: string;
  title: string;
  level: string;
  weekKey: string;
  expiresAt: Date;
  alreadyDone: boolean;
  questions: AssessmentQuestion[];
}

export class AssessmentError extends Error {}

const friendly = (error: { message: string; code?: string }) => {
  // PGRST202 = the database function does not exist yet (migration not applied).
  if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) {
    return new AssessmentError("Quizzes are being upgraded. Please try again later.");
  }
  return new AssessmentError(error.message);
};

const toOptions = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export const lessonAssessmentId = (lessonTitle: string) => `lesson:${lessonTitle}`;
export const PLACEMENT_ID = "placement";

export async function loadAssessment(id: string): Promise<AssessmentQuestion[]> {
  const { data, error } = await supabase.rpc("get_assessment", { _assessment: id });
  if (error) throw friendly(error);
  return (data ?? []).map((r) => ({ position: r.q_position, prompt: r.prompt, options: toOptions(r.options), level: r.level }));
}

export async function submitAssessment(id: string, answers: (number | null)[]): Promise<AssessmentResult> {
  const { data, error } = await supabase.rpc("submit_assessment", { _assessment: id, _answers: answers as number[] });
  if (error) throw friendly(error);
  const r = data?.[0];
  if (!r) throw new AssessmentError("No result returned");
  return { score: r.score, total: r.total, correct: r.correct ?? [], recommendedLevel: r.recommended_level, qualifiesFor: r.qualifies_for };
}

export async function loadWeeklyAssignment(): Promise<WeeklyAssignment | null> {
  const { data, error } = await supabase.rpc("get_weekly_assignment");
  if (error) throw friendly(error);
  const r = data?.[0];
  if (!r) return null;
  const qs = Array.isArray(r.questions) ? (r.questions as { position: number; prompt: string; options: unknown }[]) : [];
  return {
    assessmentId: r.assessment_id,
    title: r.title,
    level: r.level,
    weekKey: r.week_key,
    expiresAt: new Date(r.expires_at),
    alreadyDone: r.already_done,
    questions: qs.map((q) => ({ position: q.position, prompt: q.prompt, options: toOptions(q.options) })),
  };
}

/** Mirrors the database's placement thresholds, for displaying stored results only. */
export const placementLevel = (score: number, total: number) =>
  score * 4 <= total ? "A1" : score * 2 <= total ? "A2" : score * 4 <= total * 3 ? "B1" : "B2";

export const LEVEL_DESCRIPTIONS: Record<string, string> = {
  A1: "You're a beginner. Start with the basics — alphabet, greetings, and simple grammar.",
  A2: "You have basic knowledge. Build on conversations and everyday vocabulary.",
  B1: "You're intermediate. Work on expressing opinions and handling complex situations.",
  B2: "You're advanced! Focus on fluency, complex texts, and exam preparation.",
};
