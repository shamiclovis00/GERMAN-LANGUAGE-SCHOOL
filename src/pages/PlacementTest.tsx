import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle, RotateCcw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import AssessmentQuiz from "@/components/AssessmentQuiz";
import { LEVEL_DESCRIPTIONS, PLACEMENT_ID, loadAssessment, submitAssessment, type AssessmentQuestion, type AssessmentResult } from "@/lib/assessments";

const PlacementTest = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [questions, setQuestions] = useState<AssessmentQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    loadAssessment(PLACEMENT_ID).then(setQuestions).catch((e: Error) => setError(e.message));
  }, []);

  const onSubmit = async (answers: (number | null)[]) => {
    // Graded by the database; the recommendation is stored with the attempt.
    const r = await submitAssessment(PLACEMENT_ID, answers);
    setResult(r);
    if (user && r.recommendedLevel) {
      const { error: e } = await supabase.from("profiles").update({ requested_level: r.recommendedLevel }).eq("id", user.id);
      if (e) toast({ title: "Could not save your result", description: e.message, variant: "destructive" });
      else toast({ title: "Result saved", description: `${r.recommendedLevel} saved as your requested level. Your teacher will confirm your official level.` });
    }
    return r;
  };

  const restart = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };

  const level = result?.recommendedLevel ?? "A1";

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-16">
        <div className="container mx-auto px-4">
          {result ? (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
              <CheckCircle className="w-16 h-16 text-secondary mx-auto mb-4" />
              <h1 className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-2">Test Complete!</h1>
              <p className="text-primary-foreground/80 text-xl">
                You scored <span className="font-bold text-secondary">{result.score}/{result.total}</span>
              </p>
            </motion.div>
          ) : (
            <>
              <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-2">
                Placement Test
              </motion.h1>
              <p className="text-primary-foreground/70">Answer {questions?.length ?? 20} questions to find your German level</p>
            </>
          )}
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4 max-w-2xl">
          {error ? (
            <p className="text-center text-destructive">{error}</p>
          ) : !questions ? (
            <p className="text-center text-muted-foreground">Loading the test…</p>
          ) : (
            <AssessmentQuiz
              key={attempt}
              questions={questions}
              submitLabel="See My Results"
              onSubmit={onSubmit}
              onError={(m) => toast({ title: "Could not check your answers", description: m, variant: "destructive" })}
              renderResult={() => (
                <div className="text-center">
                  <p className="text-muted-foreground mb-2">Your recommended level is</p>
                  <p className="font-display text-6xl font-bold text-primary mb-4">{level}</p>
                  <p className="text-muted-foreground mb-6">{LEVEL_DESCRIPTIONS[level]}</p>
                  <div className="grid grid-cols-4 gap-2 mb-6">
                    {["A1", "A2", "B1", "B2"].map((lvl) => (
                      <div key={lvl} className={`py-3 rounded-lg text-sm font-bold ${lvl === level ? "bg-primary text-primary-foreground shadow-md" : "bg-muted text-muted-foreground"}`}>
                        {lvl}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-3">
                    <Button onClick={() => navigate("/register")} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold" size="lg">
                      Register for {level} Course <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                    <Button onClick={restart} variant="outline" className="w-full font-semibold" size="lg">
                      <RotateCcw className="w-4 h-4 mr-2" /> Retake Test
                    </Button>
                    {!user && (
                      <p className="text-xs text-muted-foreground mt-2">
                        <Link to="/login" className="text-primary hover:underline">Sign in</Link> to save this result to your profile.
                      </p>
                    )}
                  </div>
                </div>
              )}
            />
          )}
        </div>
      </section>
    </div>
  );
};

export default PlacementTest;
