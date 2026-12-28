import { Link } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { GraduationCap, Users, Clock, BookOpen, ArrowRight, Star, MapPin, CheckCircle, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import heroImg from "@/assets/hero-classroom.jpg";
import { upcomingIntake } from "@/config/site";
import { MODE_LABEL, formatIntakeDate, formatRwf, intakeFees, intakeOffersLevel, intakeRegisterPath, useOpenIntakes } from "@/lib/intakes";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { delay: i * 0.1, duration: 0.5 }
  }),
};

const courses = [
  { level: "A1", title: "Beginner", desc: "Start from scratch — alphabet, greetings, basic grammar", price: "150,000 RWF", color: "bg-emerald-500" },
  { level: "A2", title: "Elementary", desc: "Build simple conversations and everyday vocabulary", price: "150,000 RWF", color: "bg-blue-500" },
  { level: "B1", title: "Intermediate", desc: "Express opinions, handle travel and work situations", price: "150,000 RWF", color: "bg-amber-500" },
  { level: "B2", title: "Upper Intermediate", desc: "Fluent discussions, complex texts, exam preparation", price: "150,000 RWF", color: "bg-red-500" },
];

const Index = () => {
  const { next, ready: pricesReady } = useOpenIntakes();
  // Open intake with fees: its prices replace the previous fixed ones everywhere on this page.
  const liveIntake = next && intakeFees(next).length > 0 ? next : null;
  const minFee = liveIntake ? Math.min(...intakeFees(liveIntake).map(([, f]) => f)) : 0;
  // The admin's open intake wins; the old fixed date in config is only a fallback.
  const intake = next ? formatIntakeDate(next.starts_on) : upcomingIntake();
  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="relative flex items-center overflow-hidden md:min-h-[78vh]" aria-labelledby="hero-heading">
        <div className="absolute inset-0">
          <img
            src={heroImg}
            alt="Students studying German in a classroom"
            className="w-full h-full object-cover object-[70%_center] md:object-center"
            width={1920}
            height={1080}
          />
          {/* Navy behind the text, fading so the photo stays visible on the right */}
          <div className="absolute inset-0 bg-hero-overlay" />
        </div>

        <div className="container mx-auto px-4 relative z-10 pt-28 pb-14 md:pt-32 md:pb-24">
          <MotionConfig reducedMotion="user">
          <motion.div initial="hidden" animate="visible" className="max-w-2xl">
            <motion.p variants={fadeUp} custom={0} className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-6 text-sm font-medium text-primary-foreground/90">
              <span className="flex h-4 w-6 flex-col overflow-hidden rounded-[3px] shadow-sm" aria-hidden="true">
                <span className="flex-1 bg-german-black" />
                <span className="flex-1 bg-german-red" />
                <span className="flex-1 bg-german-gold" />
              </span>
              <span className="tracking-wide uppercase text-xs sm:text-sm">German Language Education</span>
              <span className="hidden sm:inline text-primary-foreground/40" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-secondary" aria-hidden="true" />
                Kabeza, Kigali
              </span>
            </motion.p>

            <motion.h1
              id="hero-heading"
              variants={fadeUp}
              custom={1}
              className="font-display text-[2.5rem] leading-[1.1] sm:text-5xl md:text-6xl lg:text-[4rem] font-bold text-primary-foreground mb-5"
            >
              Learn German.
              <br />
              <span className="text-gradient-gold">Open New Doors.</span>
            </motion.h1>

            <motion.p variants={fadeUp} custom={2} className="text-primary-foreground/85 text-base sm:text-lg md:text-xl mb-6 leading-relaxed max-w-xl">
              Build practical German language skills from A1 to B2 with experienced teachers, interactive lessons and flexible study schedules.
            </motion.p>

            {intake && (
              <motion.div variants={fadeUp} custom={2.5} className="mb-6">
                {/* Gently floats; links to registration for this intake. Still when the visitor prefers reduced motion. */}
                <motion.div className="inline-block" animate={{ y: [0, -5, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
                  <Link
                    to={next ? intakeRegisterPath(next.id) : "/register"}
                    className="group inline-flex items-center gap-x-2 gap-y-1 rounded-2xl sm:rounded-full border border-secondary/50 bg-navy-deep/40 px-4 py-2 flex-wrap text-sm font-semibold text-primary-foreground backdrop-blur-sm hover:bg-navy-deep/60 hover:border-secondary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    <span className="flex items-start sm:items-center gap-2">
                      <span className="relative mt-1.5 sm:mt-0 flex h-2 w-2 shrink-0" aria-hidden="true">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75 motion-safe:animate-ping" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
                      </span>
                      <span>Now accepting registrations · next intake starts {intake}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 pl-4 sm:pl-0 text-secondary font-semibold whitespace-nowrap">
                      Register <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                </motion.div>
              </motion.div>
            )}

            <motion.div variants={fadeUp} custom={3} className="flex flex-col sm:flex-row gap-3 sm:gap-4">
              <Button asChild size="lg" className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold text-base px-8 h-12 shadow-elevated">
                <Link to="/courses">
                  Explore Our Courses <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="bg-transparent text-primary-foreground border-2 border-primary-foreground/60 hover:bg-primary-foreground hover:text-primary font-semibold text-base px-8 h-12">
                <Link to={next ? intakeRegisterPath(next.id) : "/register"}>Register for Next Intake</Link>
              </Button>
            </motion.div>

            <motion.ul variants={fadeUp} custom={4} className="mt-8 md:mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-primary-foreground/80" aria-label="Course highlights">
              {[
                { icon: GraduationCap, label: "Levels A1 to B2" },
                { icon: Users, label: "In-class & online" },
                { icon: Clock, label: "Morning, evening & weekend" },
              ].map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  <item.icon className="w-4 h-4 text-secondary" aria-hidden="true" />
                  {item.label}
                </li>
              ))}
            </motion.ul>
          </motion.div>
          </MotionConfig>
        </div>
      </section>

      {/* Placement Test CTA */}
      <section className="bg-primary py-5">
        <div className="container mx-auto px-4 flex flex-wrap items-center justify-center gap-4 text-primary-foreground">
          <ClipboardCheck className="w-5 h-5" />
          <span className="font-semibold">Not sure which level? Take our free placement test!</span>
          <Link to="/placement-test">
            <Button size="sm" className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold ml-2">
              Take Placement Test <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Special Offer Banner */}
      <section className="bg-gold-gradient py-4">
        <div className="container mx-auto px-4 flex flex-wrap items-center justify-center gap-4 text-secondary-foreground">
          <Star className="w-5 h-5" />
          {!pricesReady ? (
            // Prices load with the intake: don't flash old prices first.
            <span className="h-7 w-72 max-w-[60vw] rounded bg-black/10 animate-pulse" aria-hidden="true" />
          ) : next && intakeFees(next).length > 0 ? (
            // Fees the admin set for the open intake replace the fixed offer text.
            <>
              <span className="font-bold text-lg">{next.name}</span>
              <span className="mx-1">•</span>
              {intakeFees(next).map(([m, f], k) => (
                <span key={m} className={k === 0 ? "font-bold text-lg" : "text-sm font-medium"}>{MODE_LABEL[m]}: {formatRwf(f)}</span>
              ))}
            </>
          ) : (
            <>
              <span className="font-bold text-lg">SPECIAL OFFER: 130,000 RWF</span>
              <span className="text-sm opacity-80">(Regular: 150,000 RWF)</span>
              <span className="mx-2">•</span>
              <span className="text-sm font-medium">Online Classes: 60,000 RWF</span>
            </>
          )}
          <Button asChild size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 ml-4 font-semibold">
            <Link to={liveIntake ? intakeRegisterPath(liveIntake.id) : "/register"}>Enroll Now</Link>
          </Button>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} className="text-center mb-16">
            <motion.h2 variants={fadeUp} custom={0} className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              Why Choose <span className="text-primary">German Language School</span>?
            </motion.h2>
            <motion.p variants={fadeUp} custom={1} className="text-muted-foreground max-w-xl mx-auto">
              We provide the best German learning experience in Rwanda with proven results.
            </motion.p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              { icon: GraduationCap, title: "Certified Teachers", desc: "Native-level instructors with international teaching certifications and years of experience." },
              { icon: Clock, title: "Flexible Schedules", desc: "Morning, evening, weekend classes and online options to fit your busy life." },
              { icon: BookOpen, title: "Proven Curriculum", desc: "Structured A1–B2 programs aligned with Goethe-Institut standards for real results." },
            ].map((feature, i) => (
              <motion.div
                key={feature.title}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                custom={i}
                className="bg-card rounded-xl p-8 shadow-card hover:shadow-elevated transition-shadow group"
              >
                <div className="w-14 h-14 rounded-lg bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-colors">
                  <feature.icon className="w-7 h-7 text-primary" />
                </div>
                <h3 className="font-display text-xl font-bold text-foreground mb-3">{feature.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{feature.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Courses Preview */}
      <section className="py-24 bg-muted">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">Our Courses</h2>
            <p className="text-muted-foreground">Levels A1 to B2 — find the right fit for you</p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {courses.map((course, i) => (
              <motion.div
                key={course.level}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                variants={fadeUp}
                custom={i}
                className="bg-card rounded-xl overflow-hidden shadow-card hover:shadow-elevated transition-all hover:-translate-y-1"
              >
                <div className={`${course.color} h-2`} />
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className={`${course.color} text-white text-xs font-bold px-3 py-1 rounded-full`}>{course.level}</span>
                    <span className="text-sm font-semibold text-primary">
                      {!pricesReady ? (
                        <span className="inline-block h-4 w-20 rounded bg-muted animate-pulse align-middle" aria-hidden="true" />
                      ) : liveIntake ? (
                        intakeOffersLevel(liveIntake, course.level) ? `from ${formatRwf(minFee)}` : "Not this intake"
                      ) : (
                        course.price
                      )}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">{course.title}</h3>
                  <p className="text-muted-foreground text-sm mb-6">{course.desc}</p>
                  <Button asChild className="w-full font-semibold" size="sm">
                    <Link
                      to={liveIntake && intakeOffersLevel(liveIntake, course.level) ? intakeRegisterPath(liveIntake.id, course.level) : liveIntake ? "/contact" : "/register"}
                      aria-label={`Enroll in ${course.level} ${course.title}`}
                    >
                      {liveIntake && !intakeOffersLevel(liveIntake, course.level) ? "Contact us" : "Enroll Now"}
                    </Link>
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Location */}
      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">Our Location</h2>
          </div>
          <div className="max-w-md mx-auto">
            {[
              { city: "Kigali", location: "Kabeza — Opposite Kanombe Sector Office", schedule: ["Monday – Friday", "Weekend Classes", "Online Program"] },
            ].map((branch) => (
              <div key={branch.city} className="bg-card rounded-xl p-8 shadow-card">
                <div className="flex items-center gap-3 mb-4">
                  <MapPin className="w-6 h-6 text-accent" />
                  <h3 className="font-display text-2xl font-bold text-foreground">Kabeza, {branch.city}</h3>
                </div>
                <p className="text-muted-foreground mb-4">{branch.location}</p>
                <div className="space-y-2">
                  {branch.schedule.map((s) => (
                    <div key={s} className="flex items-center gap-2 text-sm text-foreground">
                      <CheckCircle className="w-4 h-4 text-secondary" />
                      {s}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-hero-gradient">
        <div className="container mx-auto px-4 text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-6">
            Ready to Start Your German Journey?
          </h2>
          <div className="inline-flex items-center gap-2 bg-secondary/90 text-secondary-foreground px-6 py-3 rounded-full mb-8 font-bold text-lg shadow-elevated animate-pulse">
            <Star className="w-5 h-5" />
            {intake ? `New intake starting ${intake} — Secure your spot!` : "Enrolling now — secure your spot in the next intake!"}
          </div>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/register">
              <Button size="lg" className="bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold text-base px-10">
                Register Now
              </Button>
            </Link>
            <a href="https://wa.me/250798378927" target="_blank" rel="noopener noreferrer">
              <Button size="lg" className="bg-[hsl(142,70%,40%)] text-primary-foreground hover:bg-[hsl(142,70%,35%)] font-semibold text-base px-10">
                Chat on WhatsApp
              </Button>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Index;
