import { motion } from "framer-motion";
import { PlayCircle, CheckCircle, XCircle, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.1, duration: 0.5 } }),
};

interface Quiz {
  question: string;
  options: string[];
  correct: number;
}

interface Lesson {
  title: string;
  videoId: string;
  quiz: Quiz[];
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
        quiz: [
          { question: "How many letters are in the German alphabet?", options: ["26", "30", "28", "24"], correct: 1 },
          { question: "What is the special German letter 'ß' called?", options: ["Eszett", "Umlaut", "Doppel-S", "Beta"], correct: 0 },
          { question: "Which letters have Umlaut versions in German?", options: ["A, O, U", "E, I, O", "A, E, I", "O, U, I"], correct: 0 },
          { question: "How is the German letter 'V' typically pronounced?", options: ["Like English V", "Like English F", "Like English W", "Like English B"], correct: 1 },
          { question: "What sound does 'Z' make in German?", options: ["Like English Z", "Like 'ts'", "Like 'sh'", "Like 'th'"], correct: 1 },
        ],
      },
      {
        title: "Pronunciation Practice",
        videoId: "xYuPIQMvEsg",
        quiz: [
          { question: "How is 'ch' pronounced in 'ich'?", options: ["Like 'k'", "Like 'sh'", "A soft hissing sound", "Like 'ch' in 'church'"], correct: 2 },
          { question: "The German 'W' sounds like which English letter?", options: ["W", "V", "F", "U"], correct: 1 },
          { question: "How is 'ei' pronounced in German?", options: ["Like 'ee'", "Like 'eye'", "Like 'ay'", "Like 'oy'"], correct: 1 },
          { question: "What sound does 'eu' make in German?", options: ["Like 'ew'", "Like 'oy'", "Like 'oo'", "Like 'ay'"], correct: 1 },
          { question: "How is 'sch' pronounced?", options: ["Like 'sk'", "Like 'sh'", "Like 'ch'", "Like 'sch'"], correct: 1 },
        ],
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
        quiz: [
          { question: "What is 'dreizehn' in English?", options: ["30", "3", "13", "33"], correct: 2 },
          { question: "How do you say 25 in German?", options: ["Zweifünf", "Fünfundzwanzig", "Zwanzigfünf", "Fünfzwanzig"], correct: 1 },
          { question: "What is 'siebzig' in English?", options: ["17", "7", "70", "77"], correct: 2 },
          { question: "How do you say 100 in German?", options: ["Hundert", "Tausend", "Zehnzehn", "Hunder"], correct: 0 },
          { question: "What is 'achtundvierzig' in English?", options: ["84", "48", "44", "88"], correct: 1 },
        ],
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
        quiz: [
          { question: "Which article is used for masculine nouns?", options: ["die", "das", "der", "den"], correct: 2 },
          { question: "'Die Frau' means:", options: ["The man", "The child", "The woman", "The house"], correct: 2 },
          { question: "Which article is used for neuter nouns?", options: ["der", "die", "das", "dem"], correct: 2 },
          { question: "What is the plural article in German?", options: ["der", "die", "das", "den"], correct: 1 },
          { question: "'Das Kind' means:", options: ["The man", "The child", "The woman", "The dog"], correct: 1 },
        ],
      },
      {
        title: "Present Tense Verbs",
        videoId: "xYuPIQMvEsg",
        quiz: [
          { question: "What is the correct form: 'Ich ___ Deutsch' (lernen)?", options: ["lernt", "lerne", "lernen", "lernst"], correct: 1 },
          { question: "'Er spricht Deutsch' means:", options: ["He writes German", "He speaks German", "He reads German", "He learns German"], correct: 1 },
          { question: "Complete: 'Du ___ Kaffee' (trinken)", options: ["trinkt", "trinke", "trinkst", "trinken"], correct: 2 },
          { question: "What is 'wir gehen' in English?", options: ["We go", "We come", "We stay", "We run"], correct: 0 },
          { question: "Complete: 'Sie (she) ___ ein Buch' (lesen)", options: ["lest", "lese", "liest", "lesen"], correct: 2 },
        ],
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
        quiz: [
          { question: "How do you say 'I would like...' in German?", options: ["Ich möchte...", "Ich will...", "Ich brauche...", "Ich habe..."], correct: 0 },
          { question: "'Die Rechnung, bitte' means:", options: ["The menu, please", "The bill, please", "The food, please", "The drink, please"], correct: 1 },
          { question: "How do you say 'Enjoy your meal!' in German?", options: ["Guten Appetit!", "Prost!", "Danke schön!", "Bitte schön!"], correct: 0 },
          { question: "What does 'Herr Ober' mean?", options: ["Mr. Chef", "Waiter", "Manager", "Friend"], correct: 1 },
          { question: "'Ich hätte gern ein Wasser' means:", options: ["I have water", "I need water", "I would like a water", "I drink water"], correct: 2 },
        ],
      },
    ],
  },
];

const QuizComponent = ({ quiz, lessonTitle }: { quiz: Quiz[]; lessonTitle: string }) => {
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    if (idx === quiz[current].correct) setScore((s) => s + 1);
  };

  const handleNext = async () => {
    if (current < quiz.length - 1) {
      setCurrent((c) => c + 1);
      setSelected(null);
    } else {
      setFinished(true);
      const finalScore = score + (selected === quiz[current].correct ? 1 : 0);
      if (user) {
        await supabase.from("quiz_results").insert({
          user_id: user.id,
          lesson_id: lessonTitle,
          score: finalScore,
          total: quiz.length,
        });
        toast({ title: "Quiz saved!", description: "Check your dashboard for results." });
      }
    }
  };

  if (finished) {
    const finalScore = score;
    const pct = Math.round((finalScore / quiz.length) * 100);
    return (
      <div className="bg-muted rounded-xl p-6 mt-4 text-center">
        <h4 className="font-display text-xl font-bold text-foreground mb-2">Quiz Complete!</h4>
        <p className={`text-2xl font-bold ${pct >= 70 ? "text-green-600" : "text-accent"}`}>
          {finalScore}/{quiz.length} ({pct}%)
        </p>
        <p className="text-muted-foreground text-sm mt-2">
          {pct >= 70 ? "Great job! 🎉" : "Keep practicing! You'll improve."}
        </p>
        {!user && <p className="text-xs text-muted-foreground mt-3"><a href="/login" className="text-primary hover:underline">Sign in</a> to save your results.</p>}
      </div>
    );
  }

  const q = quiz[current];
  return (
    <div className="bg-muted rounded-xl p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h4 className="font-display font-bold text-foreground">Quiz: Question {current + 1}/{quiz.length}</h4>
        <span className="text-xs text-muted-foreground">Score: {score}</span>
      </div>
      <p className="text-foreground font-medium mb-4">{q.question}</p>
      <div className="grid grid-cols-1 gap-2">
        {q.options.map((opt, idx) => {
          let cls = "border border-border bg-card text-foreground hover:bg-primary/5";
          if (selected !== null) {
            if (idx === q.correct) cls = "border-green-500 bg-green-50 text-green-800";
            else if (idx === selected) cls = "border-destructive bg-red-50 text-red-800";
          }
          return (
            <button
              key={idx}
              onClick={() => handleSelect(idx)}
              disabled={selected !== null}
              className={`p-3 rounded-lg text-left text-sm font-medium transition-colors flex items-center gap-2 ${cls}`}
            >
              {selected !== null && idx === q.correct && <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />}
              {selected !== null && idx === selected && idx !== q.correct && <XCircle className="w-4 h-4 text-destructive shrink-0" />}
              {opt}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <Button onClick={handleNext} className="mt-4" size="sm">
          {current < quiz.length - 1 ? <>Next <ArrowRight className="w-3 h-3 ml-1" /></> : "See Results"}
        </Button>
      )}
    </div>
  );
};

const Lessons = () => {
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<{ quiz: Quiz[]; title: string } | null>(null);

  const handlePlay = (lesson: Lesson) => {
    setActiveVideo(lesson.videoId);
    setActiveQuiz({ quiz: lesson.quiz, title: lesson.title });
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
                <QuizComponent key={activeQuiz.title + activeVideo} quiz={activeQuiz.quiz} lessonTitle={activeQuiz.title} />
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
                          {lesson.quiz.length} Q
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
