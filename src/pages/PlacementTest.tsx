import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";

interface Question {
  question: string;
  options: string[];
  correct: number;
  level: "A1" | "A2" | "B1" | "B2";
}

const questions: Question[] = [
  // A1 (5 questions)
  { level: "A1", question: "How do you say 'Good morning' in German?", options: ["Guten Abend", "Guten Morgen", "Gute Nacht", "Guten Tag"], correct: 1 },
  { level: "A1", question: "What does 'Ich heiße Anna' mean?", options: ["I am from Anna", "I like Anna", "My name is Anna", "I see Anna"], correct: 2 },
  { level: "A1", question: "Which is the correct article for 'Buch' (book)?", options: ["der", "die", "das", "den"], correct: 2 },
  { level: "A1", question: "How do you say the number 7 in German?", options: ["sechs", "sieben", "acht", "neun"], correct: 1 },
  { level: "A1", question: "Complete: 'Ich ___ aus Ruanda.' (I am from Rwanda)", options: ["bist", "bin", "ist", "sind"], correct: 1 },

  // A2 (5 questions)
  { level: "A2", question: "What is the past tense of 'gehen' (to go)?", options: ["gegangt", "gegangen", "gegeht", "gehte"], correct: 1 },
  { level: "A2", question: "'Ich möchte einen Kaffee bestellen' means:", options: ["I made a coffee", "I would like to order a coffee", "I drink coffee daily", "I don't like coffee"], correct: 1 },
  { level: "A2", question: "Which preposition uses Dativ? 'Ich bin ___ Hause.'", options: ["in", "auf", "zu", "an"], correct: 2 },
  { level: "A2", question: "What does 'Geschwister' mean?", options: ["Parents", "Siblings", "Friends", "Grandparents"], correct: 1 },
  { level: "A2", question: "Choose the correct sentence:", options: ["Ich habe gestern ins Kino gegangen.", "Ich bin gestern ins Kino gegangen.", "Ich war gestern ins Kino gegangen.", "Ich hatte gestern ins Kino gegangen."], correct: 1 },

  // B1 (5 questions)
  { level: "B1", question: "Complete: 'Wenn ich reich ___, würde ich reisen.'", options: ["wäre", "bin", "war", "sei"], correct: 0 },
  { level: "B1", question: "What is a 'Nebensatz'?", options: ["Main clause", "Subordinate clause", "Question", "Imperative"], correct: 1 },
  { level: "B1", question: "'Er hat sich über das Geschenk gefreut' — 'sich freuen über' requires:", options: ["Nominativ", "Genitiv", "Dativ", "Akkusativ"], correct: 3 },
  { level: "B1", question: "Which is correct? 'Das Buch, ___ ich lese, ist spannend.'", options: ["der", "die", "das", "dem"], correct: 2 },
  { level: "B1", question: "What does 'obwohl' mean?", options: ["because", "although", "therefore", "before"], correct: 1 },

  // B2 (5 questions)
  { level: "B2", question: "'Je mehr man übt, ___ besser wird man.'", options: ["so", "desto", "als", "wie"], correct: 1 },
  { level: "B2", question: "What is the Konjunktiv II of 'können'?", options: ["konnte", "könnte", "kann", "gekonnt"], correct: 1 },
  { level: "B2", question: "Choose the correct passive: 'Das Haus ___ letztes Jahr gebaut.'", options: ["hat", "ist", "wurde", "wird"], correct: 2 },
  { level: "B2", question: "'Anstatt zu arbeiten, ___ er den ganzen Tag.'", options: ["schlief", "schlafen", "geschlafen", "schlafend"], correct: 0 },
  { level: "B2", question: "What does 'Es lässt sich nicht leugnen' mean?", options: ["It can be repeated", "It cannot be denied", "It should be forgotten", "It must be changed"], correct: 1 },
];

const getRecommendedLevel = (score: number): string => {
  if (score <= 5) return "A1";
  if (score <= 10) return "A2";
  if (score <= 15) return "B1";
  return "B2";
};

const getLevelDescription = (level: string): string => {
  switch (level) {
    case "A1": return "You're a beginner. Start with the basics — alphabet, greetings, and simple grammar.";
    case "A2": return "You have basic knowledge. Build on conversations and everyday vocabulary.";
    case "B1": return "You're intermediate. Work on expressing opinions and handling complex situations.";
    case "B2": return "You're advanced! Focus on fluency, complex texts, and exam preparation.";
    default: return "";
  }
};

const PlacementTest = () => {
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    const isCorrect = idx === questions[current].correct;
    if (isCorrect) setScore((s) => s + 1);
  };

  const handleNext = async () => {
    setAnswers([...answers, selected!]);
    if (current < questions.length - 1) {
      setCurrent((c) => c + 1);
      setSelected(null);
    } else {
      setFinished(true);
      const finalScore = score + (selected === questions[current].correct ? 1 : 0);
      const level = getRecommendedLevel(finalScore);
      if (user) {
        const { error } = await supabase.from("profiles").update({ requested_level: level }).eq("id", user.id);
        if (error) {
          toast({ title: "Could not save your result", description: error.message, variant: "destructive" });
        } else {
          toast({ title: "Result saved", description: `${level} saved as your requested level. Your teacher will confirm your official level.` });
        }
      }
    }
  };

  const handleRestart = () => {
    setCurrent(0);
    setAnswers([]);
    setSelected(null);
    setFinished(false);
    setScore(0);
  };

  const finalScore = score;
  const recommendedLevel = getRecommendedLevel(finalScore);

  if (finished) {
    return (
      <div className="pt-16 min-h-screen bg-background">
        <section className="bg-hero-gradient py-24">
          <div className="container mx-auto px-4 text-center">
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
              <CheckCircle className="w-20 h-20 text-secondary mx-auto mb-6" />
              <h1 className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">Test Complete!</h1>
              <p className="text-primary-foreground/80 text-xl mb-2">
                You scored <span className="font-bold text-secondary">{finalScore}/{questions.length}</span>
              </p>
            </motion.div>
          </div>
        </section>

        <section className="py-16">
          <div className="container mx-auto px-4 max-w-lg">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-card rounded-xl p-8 shadow-elevated text-center -mt-12 relative z-10">
              <p className="text-muted-foreground mb-2">Your recommended level is</p>
              <p className="font-display text-6xl font-bold text-primary mb-4">{recommendedLevel}</p>
              <p className="text-muted-foreground mb-8">{getLevelDescription(recommendedLevel)}</p>

              <div className="grid grid-cols-4 gap-2 mb-8">
                {["A1", "A2", "B1", "B2"].map((lvl) => (
                  <div
                    key={lvl}
                    className={`py-3 rounded-lg text-sm font-bold transition-colors ${
                      lvl === recommendedLevel
                        ? "bg-primary text-primary-foreground shadow-md"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {lvl}
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-3">
                <Button onClick={() => navigate("/register")} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold" size="lg">
                  Register for {recommendedLevel} Course <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
                <Button onClick={handleRestart} variant="outline" className="w-full font-semibold" size="lg">
                  <RotateCcw className="w-4 h-4 mr-2" /> Retake Test
                </Button>
                {!user && (
                  <p className="text-xs text-muted-foreground mt-2">
                    <a href="/login" className="text-primary hover:underline">Sign in</a> to save this result to your profile.
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        </section>
      </div>
    );
  }

  const q = questions[current];
  const progress = ((current + 1) / questions.length) * 100;

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-16">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-2">
            Placement Test
          </motion.h1>
          <p className="text-primary-foreground/70">Answer 20 questions to find your German level</p>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4 max-w-2xl">
          {/* Progress bar */}
          <div className="mb-8">
            <div className="flex items-center justify-between text-sm text-muted-foreground mb-2">
              <span>Question {current + 1} of {questions.length}</span>
              <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full font-semibold">{q.level} Level</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>

          <motion.div
            key={current}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-card rounded-xl p-8 shadow-card"
          >
            <h2 className="font-display text-xl font-bold text-foreground mb-6">{q.question}</h2>
            <div className="space-y-3">
              {q.options.map((opt, idx) => {
                let cls = "border border-border bg-background text-foreground hover:bg-primary/5 hover:border-primary/30";
                if (selected !== null) {
                  if (idx === q.correct) cls = "border-green-500 bg-green-50 text-green-800";
                  else if (idx === selected) cls = "border-destructive bg-red-50 text-red-800";
                  else cls = "border-border bg-muted text-muted-foreground";
                }
                return (
                  <button
                    key={idx}
                    onClick={() => handleSelect(idx)}
                    disabled={selected !== null}
                    className={`w-full p-4 rounded-lg text-left font-medium transition-all flex items-center gap-3 ${cls}`}
                  >
                    <span className="w-8 h-8 rounded-full border-2 border-current flex items-center justify-center text-sm font-bold shrink-0">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
                <Button onClick={handleNext} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-bold" size="lg">
                  {current < questions.length - 1 ? (
                    <>Next Question <ArrowRight className="w-4 h-4 ml-2" /></>
                  ) : (
                    "See My Results"
                  )}
                </Button>
              </motion.div>
            )}
          </motion.div>
        </div>
      </section>
    </div>
  );
};

export default PlacementTest;
