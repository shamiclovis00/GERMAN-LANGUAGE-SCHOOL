import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import { placementLevel, loadAssessment, submitAssessment, loadWeeklyAssignment, AssessmentError } from "@/lib/assessments";

describe("placementLevel (must match submit_assessment in the database)", () => {
  // Original site thresholds for 20 questions: <=5 A1, <=10 A2, <=15 B1, else B2.
  it.each([
    [0, "A1"], [5, "A1"], [6, "A2"], [10, "A2"], [11, "B1"], [15, "B1"], [16, "B2"], [20, "B2"],
  ])("%i/20 -> %s", (score, level) => {
    expect(placementLevel(score as number, 20)).toBe(level);
  });

  it("uses the same formula as the SQL function", () => {
    const sql = fs.readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261225140000_server_graded_assessments_and_chat.sql"), "utf8");
    expect(sql).toContain("CASE WHEN s * 4 <= n THEN 'A1' WHEN s * 2 <= n THEN 'A2' WHEN s * 4 <= n * 3 THEN 'B1' ELSE 'B2' END");
  });
});

describe("assessment API wrappers", () => {
  beforeEach(() => rpc.mockReset());

  it("maps questions and never expects an answer field", async () => {
    rpc.mockResolvedValue({ data: [{ q_position: 0, prompt: "Hallo?", options: ["a", "b"], level: "A1" }], error: null });
    const qs = await loadAssessment("placement");
    expect(rpc).toHaveBeenCalledWith("get_assessment", { _assessment: "placement" });
    expect(qs).toEqual([{ position: 0, prompt: "Hallo?", options: ["a", "b"], level: "A1" }]);
  });

  it("sends answers to the server for grading", async () => {
    rpc.mockResolvedValue({ data: [{ score: 1, total: 2, correct: [0, 1], recommended_level: null, qualifies_for: null }], error: null });
    const r = await submitAssessment("lesson:x", [0, 0]);
    expect(rpc).toHaveBeenCalledWith("submit_assessment", { _assessment: "lesson:x", _answers: [0, 0] });
    expect(r).toEqual({ score: 1, total: 2, correct: [0, 1], recommendedLevel: null, qualifiesFor: null });
  });

  it("explains when the database upgrade is not applied yet", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function public.get_assessment" } });
    await expect(loadAssessment("placement")).rejects.toThrow(/being upgraded/);
    await expect(loadAssessment("placement")).rejects.toBeInstanceOf(AssessmentError);
  });

  it("passes server errors through (e.g. second attempt)", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "You have already completed this week's assignment" } });
    await expect(submitAssessment("assignment:A1:0", [0])).rejects.toThrow(/already completed/);
  });

  it("returns null when there is no weekly assignment", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await loadWeeklyAssignment()).toBeNull();
  });
});

describe("question bank seed", () => {
  const bank = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../supabase/seed/assessments.json"), "utf8"));
  const all = [...bank.lessons, ...bank.assignments, bank.placement];

  it("has 75 questions with valid answers", () => {
    const qs = all.flatMap((a) => a.questions);
    expect(qs).toHaveLength(75);
    for (const q of qs) {
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.options.length);
    }
  });

  it("is fully contained in the migration", () => {
    const sql = fs.readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261225140000_server_graded_assessments_and_chat.sql"), "utf8");
    for (const a of all) expect(sql).toContain(`'${String(a.id).replace(/'/g, "''")}'`);
  });
});
