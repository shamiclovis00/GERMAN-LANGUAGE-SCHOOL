import { motion } from "framer-motion";
import { BookOpen, Lock, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import bookA1 from "@/assets/book-menschen-a1.jpg";
import bookA2 from "@/assets/book-menschen-a2.jpg";
import bookB1 from "@/assets/book-menschen-b1.jpg";
import bookB2 from "@/assets/book-sicher-b2.jpg";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.08, duration: 0.5 } }),
};

const books = [
  {
    title: "Menschen A1",
    level: "A1",
    description: "Beginner German — Coursebook & Workbook. Learn greetings, introductions, everyday vocabulary and basic grammar.",
    image: bookA1,
    includes: ["Kursbuch (Course Book)", "Arbeitsbuch (Workbook)"],
  },
  {
    title: "Menschen A2",
    level: "A2",
    description: "Elementary German — Coursebook & Workbook. Expand your skills with daily routines, travel, and simple conversations.",
    image: bookA2,
    includes: ["Kursbuch (Course Book)", "Arbeitsbuch (Workbook)"],
  },
  {
    title: "Menschen B1",
    level: "B1",
    description: "Intermediate German — Coursebook & Workbook. Master opinions, workplace language, and complex grammar structures.",
    image: bookB1,
    includes: ["Kursbuch (Course Book)", "Arbeitsbuch (Workbook)"],
  },
  {
    title: "Sicher! B2",
    level: "B2",
    description: "Upper-Intermediate German. Develop academic writing, formal discussions, and advanced reading comprehension.",
    image: bookB2,
    includes: ["Kursbuch (Course Book)", "Arbeitsbuch (Workbook)"],
  },
];

const levelColors: Record<string, string> = {
  A1: "bg-green-600 text-white",
  A2: "bg-blue-600 text-white",
  B1: "bg-amber-600 text-white",
  B2: "bg-red-600 text-white",
};

const Books = () => (
  <div className="pt-16 min-h-screen">
    <section className="bg-hero-gradient py-24">
      <div className="container mx-auto px-4">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4"
        >
          📚 Course Books
        </motion.h1>
        <p className="text-primary-foreground/80 text-lg max-w-2xl">
          Browse the official textbooks used in our German courses. These books are available for reading during your enrolled classes.
        </p>
      </div>
    </section>

    <section className="py-20 bg-background">
      <div className="container mx-auto px-4">
        <div className="flex items-center gap-3 mb-10 p-4 rounded-lg bg-muted/60 border border-border max-w-2xl">
          <Lock className="w-5 h-5 text-muted-foreground shrink-0" />
          <p className="text-sm text-muted-foreground">
            These books are for <strong>viewing only</strong> during your course. Downloads are not available — physical and digital copies are provided in class.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {books.map((book, i) => (
            <motion.div
              key={book.title}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              className="bg-card rounded-xl overflow-hidden shadow-card hover:shadow-elevated transition-all hover:-translate-y-1 group"
            >
              <div className="relative aspect-[512/720] overflow-hidden bg-muted">
                <img
                  src={book.image}
                  alt={book.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                  width={512}
                  height={720}
                />
                <Badge className={`absolute top-3 right-3 ${levelColors[book.level]} text-sm font-bold px-3 py-1`}>
                  {book.level}
                </Badge>
              </div>

              <div className="p-5">
                <h3 className="font-display text-lg font-bold text-foreground mb-2">{book.title}</h3>
                <p className="text-muted-foreground text-sm mb-4 leading-relaxed">{book.description}</p>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground uppercase tracking-wide">Includes:</p>
                  {book.includes.map((item) => (
                    <div key={item} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <BookOpen className="w-3.5 h-3.5 text-secondary shrink-0" />
                      {item}
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                  <Eye className="w-3.5 h-3.5" />
                  View only — available in class
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  </div>
);

export default Books;
