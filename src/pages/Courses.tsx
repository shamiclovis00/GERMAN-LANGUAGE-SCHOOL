import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle, Clock, BookOpen, ArrowRight, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MODE_LABEL, formatIntakeDate, formatRwf, intakeFees, intakeOffersLevel, intakeRegisterPath, useOpenIntakes } from "@/lib/intakes";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.1, duration: 0.5 } }),
};

const courses = [
  {
    level: "A1", title: "Beginner", duration: "3 months", price: "150,000 RWF", special: "130,000 RWF",
    color: "bg-emerald-500", borderColor: "border-emerald-500",
    topics: ["German alphabet & pronunciation", "Basic greetings & introductions", "Numbers, colors, and days", "Simple sentence construction", "Everyday vocabulary (food, family, weather)"],
  },
  {
    level: "A2", title: "Elementary", duration: "3 months", price: "150,000 RWF", special: "130,000 RWF",
    color: "bg-blue-500", borderColor: "border-blue-500",
    topics: ["Extended vocabulary & expressions", "Past tense and future tense", "Shopping, travel & directions", "Simple written communication", "Listening comprehension exercises"],
  },
  {
    level: "B1", title: "Intermediate", duration: "3 months", price: "150,000 RWF", special: "130,000 RWF",
    color: "bg-amber-500", borderColor: "border-amber-500",
    topics: ["Complex grammar structures", "Express opinions & arguments", "Work & education topics", "Reading comprehension", "Goethe B1 exam preparation"],
  },
  {
    level: "B2", title: "Upper Intermediate", duration: "3 months", price: "150,000 RWF", special: "130,000 RWF",
    color: "bg-red-500", borderColor: "border-red-500",
    topics: ["Advanced grammar & idioms", "Fluent conversation practice", "Academic & professional writing", "Complex text analysis", "Goethe B2 exam preparation"],
  },
];

const Courses = () => {
  // The open intake's fees win; the previous fixed prices show only when no intake is open.
  const { next, ready } = useOpenIntakes();
  const fees = next ? intakeFees(next) : [];
  const live = next && fees.length > 0 ? next : null;
  return (
  <div className="pt-16 min-h-screen">
    <section className="bg-hero-gradient py-24">
      <div className="container mx-auto px-4">
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
          Our Courses
        </motion.h1>
        <p className="text-primary-foreground/80 text-lg max-w-2xl">
          Structured German courses from A1 to B2. Choose your level and start your journey today.
        </p>
      </div>
    </section>

    <section className="py-24 bg-background">
      <div className="container mx-auto px-4">
        {!ready ? (
          // Prices load with the intake: don't flash old prices first.
          <div className="h-44 rounded-xl bg-muted animate-pulse mb-12 max-w-3xl mx-auto" aria-hidden="true" />
        ) : live ? (
          /* Open intake: its dates and fees */
          <section aria-label="Open intake" className="bg-card rounded-xl p-5 sm:p-6 shadow-card mb-12 max-w-3xl mx-auto text-center border-2 border-secondary">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Now accepting registrations</p>
            <p className="font-display text-xl sm:text-2xl font-bold text-foreground mb-2">{live.name}</p>
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground mb-4">
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
              <span>{formatIntakeDate(live.starts_on)}{live.ends_on ? ` – ${formatIntakeDate(live.ends_on)}` : ""}</span>
              {live.registration_closes_on && <span>· Register by {formatIntakeDate(live.registration_closes_on)}</span>}
            </p>
            <div className="flex flex-wrap justify-center gap-3 mb-5">
              {fees.map(([m, f]) => (
                <div key={m} className="rounded-lg bg-muted px-5 py-3 min-w-[9.5rem]">
                  <p className="text-xs text-muted-foreground">{MODE_LABEL[m]}</p>
                  <p className="font-display text-xl font-bold text-primary">{formatRwf(f)}</p>
                </div>
              ))}
            </div>
            <Button asChild className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold">
              <Link to={intakeRegisterPath(live.id)}>Register for {live.name}</Link>
            </Button>
          </section>
        ) : (
          /* No open intake: previous pricing, unchanged */
          <div className="bg-card rounded-xl p-6 shadow-card mb-12 max-w-3xl mx-auto text-center border-2 border-secondary">
            <p className="font-display text-xl font-bold text-foreground mb-1">📱 Online Classes Available</p>
            <p className="text-muted-foreground mb-2">Study from anywhere — only <span className="font-bold text-primary">60,000 RWF</span></p>
            <Link to="/register">
              <Button className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-semibold">Register for Online</Button>
            </Link>
          </div>
        )}

        <div className="space-y-8">
          {courses.map((course, i) => (
            <motion.div
              key={course.level}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              className={`bg-card rounded-xl overflow-hidden shadow-card border-l-4 ${course.borderColor}`}
            >
              <div className="p-8 md:flex md:items-start md:justify-between gap-8">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-4">
                    <span className={`${course.color} text-white text-sm font-bold px-4 py-1 rounded-full`}>{course.level}</span>
                    <h2 className="font-display text-2xl font-bold text-foreground">{course.title}</h2>
                  </div>
                  <div className="flex flex-wrap gap-4 mb-6 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {course.duration}</span>
                    <span className="flex items-center gap-1"><BookOpen className="w-4 h-4" /> In-person & Online</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {course.topics.map((topic) => (
                      <div key={topic} className="flex items-start gap-2 text-sm text-foreground">
                        <CheckCircle className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                        {topic}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-6 md:mt-0 md:text-right shrink-0">
                  {!ready ? (
                    <div className="h-28 w-44 md:ml-auto rounded-lg bg-muted animate-pulse" aria-hidden="true" />
                  ) : live && intakeOffersLevel(live, course.level) ? (
                    <>
                      <ul className="space-y-0.5 mb-1" aria-label={`${course.level} fees for ${live.name}`}>
                        {fees.map(([m, f], k) => (
                          <li key={m} className={k === 0 ? "font-display text-2xl sm:text-3xl font-bold text-primary" : "text-base font-semibold text-foreground"}>
                            <span className="text-sm font-normal text-muted-foreground mr-1.5">{MODE_LABEL[m]}</span>{formatRwf(f)}
                          </li>
                        ))}
                      </ul>
                      <p className="text-xs text-muted-foreground mb-4">{live.name}</p>
                      <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                        <Link to={intakeRegisterPath(live.id, course.level)} aria-label={`Enroll in ${course.level} for ${live.name}`}>
                          Enroll Now <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                        </Link>
                      </Button>
                    </>
                  ) : live ? (
                    <>
                      <p className="text-sm text-muted-foreground mb-4 md:max-w-[12rem] md:ml-auto">Not offered in {live.name}. Contact us about the next {course.level} class.</p>
                      <Button asChild variant="outline" className="font-semibold">
                        <Link to="/contact">Contact us</Link>
                      </Button>
                    </>
                  ) : (
                    <>
                      <p className="text-muted-foreground line-through text-sm">{course.price}</p>
                      <p className="font-display text-3xl font-bold text-primary mb-1">{course.special}</p>
                      <p className="text-xs text-muted-foreground mb-4">Special offer</p>
                      <Link to="/register">
                        <Button className="bg-primary text-primary-foreground hover:bg-primary/90 font-semibold">
                          Enroll Now <ArrowRight className="w-4 h-4 ml-2" />
                        </Button>
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  </div>
  );
};

export default Courses;
