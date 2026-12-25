import { motion } from "framer-motion";
import { Target, Eye, Globe, Award } from "lucide-react";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.1, duration: 0.5 } }),
};

const About = () => (
  <div className="pt-16 min-h-screen">
    {/* Hero */}
    <section className="bg-hero-gradient py-24">
      <div className="container mx-auto px-4">
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
          About German Language School
        </motion.h1>
        <p className="text-primary-foreground/80 text-lg max-w-2xl">
          Empowering Rwandans with the German language since day one — opening doors to education, careers, and global opportunities.
        </p>
      </div>
    </section>

    {/* Story */}
    <section className="py-24 bg-background">
      <div className="container mx-auto px-4 max-w-4xl">
        <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }}>
          <motion.h2 variants={fadeUp} custom={0} className="font-display text-3xl font-bold text-foreground mb-6">Our Story</motion.h2>
          <motion.p variants={fadeUp} custom={1} className="text-muted-foreground leading-relaxed mb-4">
            German Language School was founded with a simple yet powerful mission: to make quality German language education accessible to everyone in Rwanda. From our school in Kabeza, Kigali, and through online classes, we've helped hundreds of students achieve their language goals.
          </motion.p>
          <motion.p variants={fadeUp} custom={2} className="text-muted-foreground leading-relaxed mb-4">
            Whether you want to study in Germany, advance your career, or simply learn a new language, our structured courses from A1 to B2 will get you there. Our certified teachers use modern methods combined with real-world practice to ensure you speak German with confidence.
          </motion.p>
          <motion.p variants={fadeUp} custom={3} className="text-muted-foreground leading-relaxed">
            Today, German is one of the most valuable languages for education and employment in Europe. Rwanda's growing connection with Germany makes this the perfect time to invest in your German skills.
          </motion.p>
        </motion.div>
      </div>
    </section>

    {/* Mission & Vision */}
    <section className="py-24 bg-muted">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {[
            { icon: Target, title: "Our Mission", desc: "To provide high-quality, affordable German language education that empowers students to achieve academic, professional, and personal success on the global stage." },
            { icon: Eye, title: "Our Vision", desc: "To be Rwanda's leading German language institution, known for excellence in teaching, student success, and opening pathways to international opportunities." },
          ].map((item, i) => (
            <motion.div
              key={item.title}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              className="bg-card rounded-xl p-8 shadow-card"
            >
              <div className="w-14 h-14 rounded-lg bg-primary/10 flex items-center justify-center mb-6">
                <item.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="font-display text-2xl font-bold text-foreground mb-4">{item.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>

    {/* Why German */}
    <section className="py-24 bg-background">
      <div className="container mx-auto px-4 max-w-4xl">
        <h2 className="font-display text-3xl font-bold text-foreground mb-10 text-center">Why Learn German?</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          {[
            { icon: Globe, title: "Study in Germany", desc: "Access free or affordable university education in one of Europe's top economies." },
            { icon: Award, title: "Career Opportunities", desc: "German-speaking professionals are in high demand across engineering, healthcare, and business." },
            { icon: Globe, title: "Travel & Culture", desc: "Explore Germany, Austria, and Switzerland with confidence and cultural understanding." },
            { icon: Award, title: "Personal Growth", desc: "Learning a new language enhances cognitive abilities and opens your mind to new perspectives." },
          ].map((item, i) => (
            <motion.div
              key={item.title}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              className="flex gap-4 p-6 bg-card rounded-xl shadow-card"
            >
              <div className="w-10 h-10 rounded-lg bg-secondary/20 flex items-center justify-center shrink-0">
                <item.icon className="w-5 h-5 text-secondary" />
              </div>
              <div>
                <h3 className="font-display font-bold text-foreground mb-1">{item.title}</h3>
                <p className="text-muted-foreground text-sm">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  </div>
);

export default About;
