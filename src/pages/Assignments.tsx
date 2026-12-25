import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Navigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, ArrowRight, Clock, BookOpen, Trophy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Assignment {
  id: string;
  level: string;
  title: string;
  questions: { question: string; options: string[]; correct: number }[];
  expiresAt: Date;
}

const assignmentBank: Record<string, { title: string; questions: { question: string; options: string[]; correct: number }[] }[]> = {
  A1: [
    {
      title: "Week: Greetings & Introductions",
      questions: [
        { question: "How do you say 'Hello' formally?", options: ["Hallo", "Guten Tag", "Tschüss", "Morgen"], correct: 1 },
        { question: "'Wie heißt du?' asks for your:", options: ["Age", "Name", "Job", "Address"], correct: 1 },
        { question: "What does 'Danke' mean?", options: ["Sorry", "Please", "Thank you", "Goodbye"], correct: 2 },
        { question: "'Woher kommst du?' means:", options: ["How old are you?", "Where are you from?", "What do you do?", "Where do you live?"], correct: 1 },
        { question: "Which is a farewell?", options: ["Guten Morgen", "Bitte", "Auf Wiedersehen", "Entschuldigung"], correct: 2 },
      ],
    },
    {
      title: "Week: Colors & Objects",
      questions: [
        { question: "'Rot' means:", options: ["Blue", "Green", "Red", "Yellow"], correct: 2 },
        { question: "What color is 'Schwarz'?", options: ["White", "Black", "Gray", "Brown"], correct: 1 },
        { question: "'Der Tisch' means:", options: ["The chair", "The table", "The door", "The wall"], correct: 1 },
        { question: "What is 'das Fenster'?", options: ["The floor", "The ceiling", "The window", "The lamp"], correct: 2 },
        { question: "'Blau' is:", options: ["Blue", "Brown", "Pink", "Orange"], correct: 0 },
      ],
    },
  ],
  A2: [
    {
      title: "Week: Daily Routines",
      questions: [
        { question: "'Ich stehe um 7 Uhr auf' means:", options: ["I eat at 7", "I sleep at 7", "I wake up at 7", "I leave at 7"], correct: 2 },
        { question: "What does 'frühstücken' mean?", options: ["To have dinner", "To have breakfast", "To cook", "To shop"], correct: 1 },
        { question: "'Ich dusche mich' — 'sich duschen' is:", options: ["Reflexive verb", "Modal verb", "Irregular verb", "Passive verb"], correct: 0 },
        { question: "'Abends' means:", options: ["In the morning", "At noon", "In the evening", "At night"], correct: 2 },
        { question: "Complete: 'Ich ___ jeden Tag zur Arbeit.' (fahren)", options: ["fährt", "fahre", "fahren", "fuhr"], correct: 1 },
      ],
    },
  ],
  B1: [
    {
      title: "Week: Expressing Opinions",
      questions: [
        { question: "'Meiner Meinung nach' means:", options: ["In my opinion", "According to studies", "Generally speaking", "Without doubt"], correct: 0 },
        { question: "Which conjunction means 'because'?", options: ["obwohl", "weil", "aber", "oder"], correct: 1 },
        { question: "'Ich finde, dass...' requires:", options: ["Verb second position", "Verb at end", "No verb", "Two verbs"], correct: 1 },
        { question: "'Einerseits... andererseits' means:", options: ["First... then", "On one hand... on the other", "Both... and", "Neither... nor"], correct: 1 },
        { question: "'Es kommt darauf an' means:", options: ["It's coming", "It depends", "It's expensive", "It's important"], correct: 1 },
      ],
    },
  ],
  B2: [
    {
      title: "Week: Advanced Grammar",
      questions: [
        { question: "Konjunktiv II of 'sein':", options: ["wäre", "würde sein", "sei", "ist"], correct: 0 },
        { question: "'Nachdem er gegessen hatte, ___ er.'", options: ["geht", "ging", "gehen", "gegangen"], correct: 1 },
        { question: "Passive voice: 'Das Buch wird ___.'", options: ["lesen", "gelesen", "las", "liest"], correct: 1 },
        { question: "'Je... desto' structure requires:", options: ["Comparative forms", "Superlative forms", "Infinitive", "Past participle"], correct: 0 },
        { question: "'Lassen + Infinitiv' expresses:", options: ["Permission or causation", "Obligation", "Possibility", "Hope"], correct: 0 },
      ],
    },
  ],
};

const getWeeklyAssignment = (level: string): Assignment | null => {
  const bank = assignmentBank[level];
  if (!bank || bank.length === 0) return null;

  // Rotate through assignments based on current week number
  const weekNum = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
  const idx = weekNum % bank.length;
  const assignment = bank[idx];

  const now = new Date();
  const dayOfWeek = now.getDay();
  const daysUntilSunday = 7 - dayOfWeek;
  const expiry = new Date(now);
  expiry.setDate(expiry.getDate() + daysUntilSunday);
  expiry.setHours(23, 59, 59, 999);

  return {
    id: `${level}-week-${weekNum}`,
    level,
    title: assignment.title,
    questions: assignment.questions,
    expiresAt: expiry,
  };
};

const Assignments = () => {
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [alreadyDone, setAlreadyDone] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (user) {
      supabase.from("profiles").select("*").eq("id", user.id).single().then(({ data }) => {
        setProfile(data);
        if (data) {
          const a = getWeeklyAssignment(data.level || "A1");
          setAssignment(a);
          // Check if already completed
          if (a) {
            supabase
              .from("quiz_results")
              .select("id")
              .eq("user_id", user.id)
              .eq("lesson_id", a.id)
              .then(({ data: results }) => {
                if (results && results.length > 0) setAlreadyDone(true);
              });
          }
        }
      });
    }
  }, [user]);

  if (loading) return <div className="pt-16 min-h-screen flex items-center justify-center text-muted-foreground">Loading...</div>;
  if (!user) return <Navigate to="/login" />;

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    if (idx === assignment!.questions[current].correct) setScore((s) => s + 1);
  };

  const handleNext = async () => {
    if (current < assignment!.questions.length - 1) {
      setCurrent((c) => c + 1);
      setSelected(null);
    } else {
      setFinished(true);
      const finalScore = score + (selected === assignment!.questions[current].correct ? 1 : 0);
      await supabase.from("quiz_results").insert({
        user_id: user!.id,
        lesson_id: assignment!.id,
        score: finalScore,
        total: assignment!.questions.length,
      });

      // 80%+ suggests the student is ready for the next level. Only a teacher
      // (admin) can change the official level, so record it as a request.
      const pct = (finalScore / assignment!.questions.length) * 100;
      if (pct >= 80) {
        const levels = ["A1", "A2", "B1", "B2"];
        const currentIdx = levels.indexOf(profile?.level || "A1");
        if (currentIdx < levels.length - 1) {
          const nextLevel = levels[currentIdx + 1];
          await supabase.from("profiles").update({ requested_level: nextLevel }).eq("id", user!.id);
          toast({
            title: "🎉 Excellent work!",
            description: `You qualify for ${nextLevel}. Your teacher will review and confirm your new level.`,
          });
        } else {
          toast({ title: "Assignment Complete!", description: `You scored ${finalScore}/${assignment!.questions.length}. You're at the highest level!` });
        }
      } else {
        toast({ title: "Assignment Complete!", description: `You scored ${finalScore}/${assignment!.questions.length}. Keep practicing!` });
      }
    }
  };

  const timeLeft = assignment ? Math.max(0, Math.ceil((assignment.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))) : 0;

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-16">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-2">
            Weekly Assignment
          </motion.h1>
          <p className="text-primary-foreground/70">Level: {profile?.level || "A1"} • Adaptive assignments that match your progress</p>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4 max-w-2xl">
          {!assignment ? (
            <div className="bg-card rounded-xl p-8 shadow-card text-center">
              <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No assignments available right now. Check back next week!</p>
            </div>
          ) : alreadyDone && !finished ? (
            <div className="bg-card rounded-xl p-8 shadow-card text-center">
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h2 className="font-display text-2xl font-bold text-foreground mb-2">Assignment Completed!</h2>
              <p className="text-muted-foreground mb-6">You've already completed this week's assignment. New one arrives in {timeLeft} days.</p>
              <Link to="/dashboard">
                <Button className="font-semibold">View Dashboard <ArrowRight className="w-4 h-4 ml-2" /></Button>
              </Link>
            </div>
          ) : finished ? (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-card rounded-xl p-8 shadow-card text-center">
              <Trophy className="w-16 h-16 text-secondary mx-auto mb-4" />
              <h2 className="font-display text-2xl font-bold text-foreground mb-2">Assignment Complete!</h2>
              <p className={`text-3xl font-bold mb-4 ${score / assignment.questions.length >= 0.7 ? "text-green-600" : "text-accent"}`}>
                {score}/{assignment.questions.length} ({Math.round((score / assignment.questions.length) * 100)}%)
              </p>
              <p className="text-muted-foreground mb-6">
                {score / assignment.questions.length >= 0.8 ? "Excellent! You've been promoted to the next level! 🚀" : "Keep studying and try again next week!"}
              </p>
              <Link to="/dashboard">
                <Button className="font-semibold">View Dashboard <ArrowRight className="w-4 h-4 ml-2" /></Button>
              </Link>
            </motion.div>
          ) : (
            <>
              {/* Assignment header */}
              <div className="bg-card rounded-xl p-6 shadow-card mb-6 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-foreground">{assignment.title}</h2>
                  <p className="text-sm text-muted-foreground">{assignment.questions.length} questions • Level {assignment.level}</p>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted px-3 py-2 rounded-lg">
                  <Clock className="w-4 h-4" />
                  {timeLeft} days left
                </div>
              </div>

              {/* Progress */}
              <div className="h-2 bg-muted rounded-full overflow-hidden mb-6">
                <motion.div className="h-full bg-primary rounded-full" animate={{ width: `${((current + 1) / assignment.questions.length) * 100}%` }} />
              </div>

              {/* Question */}
              <motion.div key={current} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="bg-card rounded-xl p-8 shadow-card">
                <p className="text-xs text-muted-foreground mb-2">Question {current + 1} of {assignment.questions.length}</p>
                <h3 className="font-display text-lg font-bold text-foreground mb-6">{assignment.questions[current].question}</h3>
                <div className="space-y-3">
                  {assignment.questions[current].options.map((opt, idx) => {
                    let cls = "border border-border bg-background text-foreground hover:bg-primary/5";
                    if (selected !== null) {
                      if (idx === assignment.questions[current].correct) cls = "border-green-500 bg-green-50 text-green-800";
                      else if (idx === selected) cls = "border-destructive bg-red-50 text-red-800";
                      else cls = "border-border bg-muted text-muted-foreground";
                    }
                    return (
                      <button
                        key={idx}
                        onClick={() => handleSelect(idx)}
                        disabled={selected !== null}
                        className={`w-full p-4 rounded-lg text-left font-medium transition-all ${cls}`}
                      >
                        {selected !== null && idx === assignment.questions[current].correct && <CheckCircle className="w-4 h-4 text-green-600 inline mr-2" />}
                        {selected !== null && idx === selected && idx !== assignment.questions[current].correct && <XCircle className="w-4 h-4 text-destructive inline mr-2" />}
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {selected !== null && (
                  <Button onClick={handleNext} className="mt-6 w-full font-bold" size="lg">
                    {current < assignment.questions.length - 1 ? <>Next Question <ArrowRight className="w-4 h-4 ml-2" /></> : "Submit Assignment"}
                  </Button>
                )}
              </motion.div>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

export default Assignments;
