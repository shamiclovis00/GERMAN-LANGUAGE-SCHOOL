import { motion } from "framer-motion";
import { Languages, Award, Briefcase } from "lucide-react";
import teacherCyprien from "@/assets/teacher-cyprien.jpg";
import teacherClovis from "@/assets/teacher-clovis.jpg";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.1, duration: 0.5 } }),
};

const teachers = [
  {
    name: "Niyonsenga Cyprien",
    role: "German Language Instructor",
    image: teacherCyprien,
    experience: "4 years of teaching experience",
    qualification: "Certified German Instructor",
    languages: "German, English, Kinyarwanda, French",
  },
  {
    name: "Mwiseneza Shami Clovis",
    role: "Senior German Instructor",
    image: teacherClovis,
    experience: "5 years of teaching experience",
    qualification: "Certified German Instructor",
    languages: "German, English, Kinyarwanda, French",
  },
];

const Teachers = () => (
  <div className="pt-16 min-h-screen">
    <section className="bg-hero-gradient py-24">
      <div className="container mx-auto px-4">
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
          Our Teachers
        </motion.h1>
        <p className="text-primary-foreground/80 text-lg max-w-2xl">
          Certified, experienced, and passionate about helping you speak German with confidence.
        </p>
      </div>
    </section>

    <section className="py-24 bg-background">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-2 gap-8 max-w-3xl mx-auto">
          {teachers.map((teacher, i) => (
            <motion.div
              key={teacher.name}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={fadeUp}
              custom={i}
              className="bg-card rounded-xl overflow-hidden shadow-card hover:shadow-elevated transition-shadow"
            >
              <div className="aspect-square overflow-hidden">
                <img src={teacher.image} alt={teacher.name} className="w-full h-full object-cover" loading="lazy" width={512} height={512} />
              </div>
              <div className="p-6">
                <h3 className="font-display text-xl font-bold text-foreground mb-1">{teacher.name}</h3>
                <p className="text-primary font-semibold text-sm mb-4">{teacher.role}</p>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start gap-2 text-muted-foreground">
                    <Briefcase className="w-4 h-4 mt-0.5 text-secondary shrink-0" />
                    {teacher.experience}
                  </div>
                  <div className="flex items-start gap-2 text-muted-foreground">
                    <Award className="w-4 h-4 mt-0.5 text-secondary shrink-0" />
                    {teacher.qualification}
                  </div>
                  <div className="flex items-start gap-2 text-muted-foreground">
                    <Languages className="w-4 h-4 mt-0.5 text-secondary shrink-0" />
                    {teacher.languages}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  </div>
);

export default Teachers;
