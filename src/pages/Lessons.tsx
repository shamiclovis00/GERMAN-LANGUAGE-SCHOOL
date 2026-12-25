import { motion } from "framer-motion";
import { PlayCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import AssessmentQuiz from "@/components/AssessmentQuiz";
import { lessonAssessmentId, loadAssessment, submitAssessment, type AssessmentQuestion } from "@/lib/assessments";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.1, duration: 0.5 } }),
};

interface Lesson {
  title: string;
  videoId: string;
}

interface Category {
  topic: string;
  level: string;
  lessons: Lesson[];
}

const categories: Category[] = [
  {
    topic: "Alphabet & Pronunciation",
    level: "A1",
    lessons: [
      {
        title: "German Alphabet – Full Guide",
        videoId: "VimJdZlhjyM",
      },
      {
        title: "Pronunciation Practice",
        videoId: "xYuPIQMvEsg",
      },
    ],
  },
  {
    topic: "Numbers & Counting",
    level: "A1",
    lessons: [
      {
        title: "Numbers 1–100 in German",
        videoId: "HDaH9GWowcE",
      },
    ],
  },
  {
    topic: "Basic Grammar",
    level: "A1–A2",
    lessons: [
      {
        title: "Articles: der, die, das",
        videoId: "VimJdZlhjyM",
      },
      {
        title: "Present Tense Verbs",
        videoId: "xYuPIQMvEsg",
      },
    ],
  },
  {
    topic: "Conversations",
    level: "A2–B1",
    lessons: [
      {
        title: "At the Restaurant",
        videoId: "HDaH9GWowcE",
      },
    ],
  },
];

const LessonQuiz = ({ lessonTitle }: { lessonTitle: string }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [questions, setQuestions] = useState<AssessmentQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAssessment(lessonAssessmentId(lessonTitle))
      .then((qs) => !cancelled && setQuestions(qs))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [lessonTitle]);

  if (error) return <p className="bg-muted rounded-xl p-6 mt-4 text-sm text-muted-foreground">{error}</p>;
  if (!questions) return <p className="bg-muted rounded-xl p-6 mt-4 text-sm text-muted-foreground">Loading quiz…</p>;
  if (questions.length === 0) return null;

  return (
    <AssessmentQuiz
      variant="compact"
      questions={questions}
      submitLabel="See Results"
      onSubmit={async (answers) => {
        const r = await submitAssessment(lessonAssessmentId(lessonTitle), answers);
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
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<string | null>(null);

  const handlePlay = (lesson: Lesson) => {
    setActiveVideo(lesson.videoId);
    setActiveQuiz(lesson.title);
  };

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

      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          {activeVideo && (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-4xl mx-auto mb-8">
              <div className="relative w-full pb-[56.25%] rounded-xl overflow-hidden shadow-elevated">
                <iframe
                  className="absolute inset-0 w-full h-full"
                  src={`https://www.youtube.com/embed/${activeVideo}?rel=0&autoplay=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title="Video lesson"
                />
              </div>
              {activeQuiz && (
                <LessonQuiz key={activeQuiz + activeVideo} lessonTitle={activeQuiz} />
              )}
            </motion.div>
          )}

          <div className="space-y-12">
            {categories.map((cat, ci) => (
              <motion.div key={cat.topic} initial="hidden" whileInView="visible" viewport={{ once: true }} variants={fadeUp} custom={ci}>
                <div className="flex items-center gap-3 mb-6">
                  <h2 className="font-display text-2xl font-bold text-foreground">{cat.topic}</h2>
                  <span className="text-xs font-semibold bg-primary/10 text-primary px-3 py-1 rounded-full">{cat.level}</span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {cat.lessons.map((lesson) => (
                    <button
                      key={lesson.title + lesson.videoId}
                      onClick={() => handlePlay(lesson)}
                      className="bg-card rounded-xl overflow-hidden shadow-card hover:shadow-elevated transition-all hover:-translate-y-1 text-left group"
                    >
                      <div className="relative aspect-video bg-muted">
                        <img
                          src={`https://img.youtube.com/vi/${lesson.videoId}/mqdefault.jpg`}
                          alt={lesson.title}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-foreground/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <PlayCircle className="w-14 h-14 text-primary-foreground" />
                        </div>
                      </div>
                      <div className="p-4 flex items-center justify-between">
                        <h3 className="font-semibold text-foreground">{lesson.title}</h3>
                        <span className="text-xs bg-secondary/20 text-secondary-foreground px-2 py-1 rounded-full font-medium">
                          Quiz
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Lessons;
