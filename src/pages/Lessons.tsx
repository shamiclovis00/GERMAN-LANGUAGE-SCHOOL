import { motion } from "framer-motion";
import { Play, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import AssessmentQuiz from "@/components/AssessmentQuiz";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { loadAssessment, submitAssessment, type AssessmentQuestion } from "@/lib/assessments";
import { FILTER_LEVELS, fetchPublishedLessons, levelLabel, levelMatches, youtubeEmbed, youtubeThumb, type PublicLesson } from "@/lib/lessons";

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: Math.min(i, 6) * 0.06, duration: 0.4 } }),
};

const LessonQuiz = ({ assessmentId }: { assessmentId: string }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [questions, setQuestions] = useState<AssessmentQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAssessment(assessmentId)
      .then((qs) => !cancelled && setQuestions(qs))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [assessmentId]);

  if (error) return <p className="bg-muted rounded-xl p-6 mt-4 text-sm text-muted-foreground">{error}</p>;
  if (!questions) return <p className="bg-muted rounded-xl p-6 mt-4 text-sm text-muted-foreground">Loading quiz…</p>;
  if (questions.length === 0) return null;

  return (
    <AssessmentQuiz
      variant="compact"
      questions={questions}
      submitLabel="See Results"
      onSubmit={async (answers) => {
        const r = await submitAssessment(assessmentId, answers);
        if (user) toast({ title: "Quiz saved!", description: "Check your dashboard for results." });
        return r;
      }}
      onError={(m) => toast({ title: "Could not check your answers", description: m, variant: "destructive" })}
      renderResult={(r) => (
        <p className="text-center text-muted-foreground text-sm">
          {r.score / r.total >= 0.7 ? "Great job! 🎉" : "Keep practicing! You'll improve."}
          {!user && <> <a href="/login" className="text-primary hover:underline">Sign in</a> to save your results.</>}
        </p>
      )}
    />
  );
};

const Lessons = () => {
  const [lessons, setLessons] = useState<PublicLesson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState<string>("all");
  const [active, setActive] = useState<PublicLesson | null>(null);

  const load = useCallback(() => {
    setError(null);
    setLessons(null);
    fetchPublishedLessons()
      .then(setLessons)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => (lessons ?? []).filter((l) => level === "all" || levelMatches(l.level, level)), [lessons, level]);

  return (
    <div className="pt-16 min-h-screen">
      <section className="bg-hero-gradient py-24">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
            Video Lessons
          </motion.h1>
          <p className="text-primary-foreground/80 text-lg max-w-2xl">
            Watch lessons and take quizzes to check your understanding. Sign in to track your progress!
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16 bg-background">
        <div className="container mx-auto px-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-8">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by level">
              {["all", ...FILTER_LEVELS].map((l) => (
                <Button
                  key={l}
                  type="button"
                  size="sm"
                  variant={level === l ? "default" : "outline"}
                  aria-pressed={level === l}
                  className="rounded-full"
                  onClick={() => setLevel(l)}
                >
                  {l === "all" ? "All levels" : l}
                </Button>
              ))}
            </div>
            {lessons && (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {shown.length} lesson{shown.length === 1 ? "" : "s"}
              </p>
            )}
          </div>

          {error ? (
            <div className="bg-card rounded-xl shadow-card p-8 text-center max-w-lg mx-auto">
              <p className="text-foreground font-medium mb-1">Lessons could not be loaded</p>
              <p className="text-sm text-muted-foreground mb-4">Please check your connection and try again.</p>
              <Button variant="outline" onClick={load}>
                <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" /> Try again
              </Button>
            </div>
          ) : !lessons ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-hidden="true">
              {[0, 1, 2].map((k) => (
                <div key={k} className="bg-card rounded-xl shadow-card overflow-hidden">
                  <div className="aspect-video bg-muted animate-pulse" />
                  <div className="p-4 space-y-2">
                    <div className="h-3 w-24 bg-muted rounded animate-pulse" />
                    <div className="h-4 w-48 bg-muted rounded animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : shown.length === 0 ? (
            <div className="bg-card rounded-xl shadow-card p-8 text-center max-w-lg mx-auto">
              <p className="text-foreground font-medium mb-1">{lessons.length === 0 ? "New lessons are coming soon" : `No ${level} lessons yet`}</p>
              <p className="text-sm text-muted-foreground">
                {lessons.length === 0 ? "Please check back later." : "Try another level, or choose All levels."}
              </p>
            </div>
          ) : (
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {shown.map((lesson, i) => (
                <motion.li key={lesson.id} initial="hidden" animate="visible" variants={fadeUp} custom={i}>
                  <button
                    type="button"
                    onClick={() => setActive(lesson)}
                    aria-label={`Play ${lesson.title}`}
                    className="group w-full h-full flex flex-col bg-card rounded-xl overflow-hidden shadow-card hover:shadow-elevated transition-all hover:-translate-y-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="relative aspect-video bg-muted overflow-hidden">
                      <img src={youtubeThumb(lesson.youtube_id)} alt="" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" aria-hidden="true" />
                      <span className="absolute left-3 bottom-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-elevated transition-transform group-hover:scale-110" aria-hidden="true">
                        <Play className="w-5 h-5 ml-0.5 fill-current" />
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <p className="text-xs font-medium text-muted-foreground">{lesson.topic}</p>
                      <h2 className="font-display text-lg font-bold text-foreground leading-snug">{lesson.title}</h2>
                      <div className="mt-auto pt-1 flex flex-wrap gap-2">
                        <span className="text-xs font-semibold bg-primary/10 text-primary px-2.5 py-1 rounded-full">{levelLabel(lesson.level)}</span>
                        {lesson.assessment_id && <span className="text-xs font-medium bg-secondary/20 text-secondary-foreground px-2.5 py-1 rounded-full">Quiz</span>}
                      </div>
                    </div>
                  </button>
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent
          className="max-w-4xl w-[calc(100vw-1.5rem)] max-h-[92vh] overflow-y-auto p-3 sm:p-6 gap-3"
          // Focus the pop-up itself, not the YouTube player: a focused player keeps the Esc key to itself.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
        >
          {active && (
            <>
              <DialogHeader className="pr-8 text-left">
                <DialogTitle className="font-display text-lg sm:text-xl">{active.title}</DialogTitle>
                <DialogDescription>
                  {active.topic} · {levelLabel(active.level)}
                </DialogDescription>
              </DialogHeader>
              <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black">
                <iframe
                  className="absolute inset-0 w-full h-full"
                  src={youtubeEmbed(active.youtube_id)}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title={`Video: ${active.title}`}
                />
              </div>
              {active.assessment_id && <LessonQuiz key={active.id} assessmentId={active.assessment_id} />}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Lessons;
