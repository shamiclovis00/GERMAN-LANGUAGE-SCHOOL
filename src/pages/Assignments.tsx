import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckCircle, ArrowRight, Clock, BookOpen, Trophy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import AssessmentQuiz from "@/components/AssessmentQuiz";
import { loadWeeklyAssignment, submitAssessment, type WeeklyAssignment } from "@/lib/assessments";

const Assignments = () => {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const [assignment, setAssignment] = useState<WeeklyAssignment | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!user) return;
    // The database picks this week's assignment for the student's OFFICIAL level.
    loadWeeklyAssignment()
      .then((a) => {
        setAssignment(a);
        setState(a ? "ready" : "none");
      })
      .catch((e: Error) => {
        setError(e.message);
        setState("error");
      });
  }, [user]);

  if (loading) return <div className="pt-16 min-h-screen flex items-center justify-center text-muted-foreground">Loading...</div>;
  if (!user) return <Navigate to="/login" />;

  const timeLeft = assignment ? Math.max(0, Math.ceil((assignment.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : 0;

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-16">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-2">
            Weekly Assignment
          </motion.h1>
          <p className="text-primary-foreground/70">
            {assignment ? `Level: ${assignment.level} • ` : ""}Assignments that match your official level
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4 max-w-2xl">
          {state === "loading" ? (
            <p className="text-center text-muted-foreground">Loading your assignment…</p>
          ) : state === "error" ? (
            <div className="bg-card rounded-xl p-8 shadow-card text-center">
              <p className="text-destructive font-medium">{error}</p>
            </div>
          ) : state === "none" || !assignment ? (
            <div className="bg-card rounded-xl p-8 shadow-card text-center">
              <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No assignments available right now. Check back next week!</p>
            </div>
          ) : assignment.alreadyDone && !submitted ? (
            <div className="bg-card rounded-xl p-8 shadow-card text-center">
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h2 className="font-display text-2xl font-bold text-foreground mb-2">Assignment Completed!</h2>
              <p className="text-muted-foreground mb-6">You've already completed this week's assignment. A new one arrives in {timeLeft} days.</p>
              <Link to="/dashboard">
                <Button className="font-semibold">View Dashboard <ArrowRight className="w-4 h-4 ml-2" /></Button>
              </Link>
            </div>
          ) : (
            <>
              {!submitted && (
                <div className="bg-card rounded-xl p-6 shadow-card mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-foreground">{assignment.title}</h2>
                    <p className="text-sm text-muted-foreground">{assignment.questions.length} questions • Level {assignment.level} • one attempt</p>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted px-3 py-2 rounded-lg self-start sm:self-auto">
                    <Clock className="w-4 h-4" />
                    {timeLeft} days left
                  </div>
                </div>
              )}
              <AssessmentQuiz
                questions={assignment.questions}
                submitLabel="Submit Assignment"
                onSubmit={async (answers) => {
                  const r = await submitAssessment(assignment.assessmentId, answers);
                  setSubmitted(true);
                  toast({
                    title: r.qualifiesFor ? "🎉 Excellent work!" : "Assignment Complete!",
                    description: r.qualifiesFor
                      ? `You scored ${r.score}/${r.total}. You may be ready for ${r.qualifiesFor}; your teacher will review your progress.`
                      : `You scored ${r.score}/${r.total}.`,
                  });
                  return r;
                }}
                onError={(m) => toast({ title: "Could not submit", description: m, variant: "destructive" })}
                renderResult={(r) => (
                  <div className="text-center">
                    <Trophy className="w-12 h-12 text-secondary mx-auto mb-3" />
                    <p className="text-muted-foreground mb-4">
                      {r.qualifiesFor
                        ? `Excellent! You may be ready for ${r.qualifiesFor}. Your teacher will review your progress and confirm any level change.`
                        : "Keep studying. A new assignment arrives next week!"}
                    </p>
                    <Link to="/dashboard">
                      <Button className="font-semibold">View Dashboard <ArrowRight className="w-4 h-4 ml-2" /></Button>
                    </Link>
                  </div>
                )}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default Assignments;
