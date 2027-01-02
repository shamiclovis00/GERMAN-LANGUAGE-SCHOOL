import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { upcomingIntake } from "@/config/site";
import { uuidv4 } from "@/lib/uuid";
import { MODE_LABEL, formatIntakeDate, formatRwf, useOpenIntakes } from "@/lib/intakes";

const Register = () => {
  const { intakes, next } = useOpenIntakes();
  const intake = next ? formatIntakeDate(next.starts_on) : upcomingIntake();
  const { toast } = useToast();
  const { user } = useAuth();
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "", phone: "", email: "", level: "", time: "", mode: "", intakeId: "",
  });
  // Default to the next open intake once intakes have loaded.
  // ?intake=<id> (from the banner or homepage) preselects that intake, if it is open.
  const [params] = useSearchParams();
  const linked = params.get("intake");
  const linkedId = linked && intakes?.some((i) => i.id === linked) ? linked : "";
  const chosenId = form.intakeId || linkedId || next?.id || "";
  const chosen = intakes?.find((i) => i.id === chosenId) ?? null;
  const fee = (m: "inperson" | "online" | "hybrid") => (chosen ? chosen[`fee_${m}` as const] : null);
  const offers = (m: string) => !chosen || chosen.class_modes.length === 0 || chosen.class_modes.includes(m);
  const levelOffered = (l: string) => !chosen || chosen.levels.length === 0 || chosen.levels.includes(l);
  // ?level=A1 (from a course's Enroll Now) preselects that level, if offered.
  const linkedLevel = params.get("level");
  const level = form.level || (linkedLevel && ["A1", "A2", "B1", "B2"].includes(linkedLevel) && levelOffered(linkedLevel) ? linkedLevel : "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!level || !form.time || !form.mode) {
      toast({ title: "Please complete the form", description: "Choose a level, a preferred schedule and a class mode.", variant: "destructive" });
      return;
    }
    setLoading(true);
    // The ID is made here because visitors may not read registrations back (RLS).
    const registrationId = uuidv4();
    const { error } = await supabase.from("registrations").insert({
      id: registrationId,
      user_id: user?.id || null,
      full_name: form.name,
      phone: form.phone,
      email: form.email,
      level,
      preferred_time: form.time,
      class_mode: form.mode,
      // Only sent when the intakes feature is live (otherwise the column may not exist yet).
      ...(chosen ? { intake_id: chosen.id } : {}),
    });
    setLoading(false);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      // Emails (school + student confirmation) are sent by the server from the saved row.
      // The registration is already saved, so an email failure never blocks it.
      supabase.functions
        .invoke("send-registration-email", { body: { registration_id: registrationId } })
        .then(({ error: fnError }) => {
          if (fnError) console.error("Registration email failed:", fnError);
        })
        .catch((emailError) => console.error("Registration email failed:", emailError));
      setSubmitted(true);
      toast({ title: "Registration submitted!", description: "We'll contact you shortly to confirm." });
    }
  };

  if (submitted) {
    return (
      <div className="pt-16 min-h-screen flex items-center justify-center bg-background">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center p-12">
          <div className="w-20 h-20 rounded-full bg-secondary/20 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-secondary" />
          </div>
          <h2 className="font-display text-3xl font-bold text-foreground mb-4">Registration Received!</h2>
          <p className="text-muted-foreground mb-2">Thank you, <strong>{form.name}</strong>.</p>
          <p className="text-muted-foreground">We'll contact you on <strong>{form.phone}</strong> to confirm your enrollment.</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="pt-16 min-h-screen">
      <section className="bg-hero-gradient py-24">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
            Register Now
          </motion.h1>
          <p className="text-primary-foreground/80 text-lg">{intake ? `Secure your spot in our next intake — ${intake}` : "Secure your spot in our next intake"}</p>
        </div>
      </section>

      <section className="py-24 bg-background">
        <div className="container mx-auto px-4 max-w-xl">
          <div className="bg-card rounded-xl p-8 shadow-elevated">
            <h2 className="font-display text-2xl font-bold text-foreground mb-6">Student Registration</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <Input type="tel" placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
              <Input type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />

              {intakes && intakes.length > 0 && (
                <div>
                  <Select value={chosenId} onValueChange={(v) => setForm({ ...form, intakeId: v })}>
                    <SelectTrigger aria-label="Intake"><SelectValue placeholder="Choose an intake" /></SelectTrigger>
                    <SelectContent>
                      {intakes.map((i) => (
                        <SelectItem key={i.id} value={i.id}>{i.name} — starts {formatIntakeDate(i.starts_on)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {chosen && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {`Classes run ${formatIntakeDate(chosen.starts_on)}${chosen.ends_on ? ` – ${formatIntakeDate(chosen.ends_on)}` : ""}. `}
                      {chosen.registration_closes_on ? `Register by ${formatIntakeDate(chosen.registration_closes_on)}. ` : ""}
                      {chosen.public_note ?? ""}
                    </p>
                  )}
                </div>
              )}

              <Select value={level} onValueChange={(v) => setForm({ ...form, level: v })} required>
                <SelectTrigger><SelectValue placeholder="Select Level" /></SelectTrigger>
                <SelectContent>
                  {[["A1", "Beginner"], ["A2", "Elementary"], ["B1", "Intermediate"], ["B2", "Upper Intermediate"]].filter(([l]) => levelOffered(l)).map(([l, n]) => (
                    <SelectItem key={l} value={l}>{l} — {n}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select onValueChange={(v) => setForm({ ...form, time: v })} required>
                <SelectTrigger><SelectValue placeholder="Preferred Schedule" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="morning">Morning (Mon–Fri)</SelectItem>
                  <SelectItem value="evening">Evening (Mon–Fri)</SelectItem>
                  <SelectItem value="weekend">Weekend Classes</SelectItem>
                </SelectContent>
              </Select>

              <Select onValueChange={(v) => setForm({ ...form, mode: v })} required>
                <SelectTrigger><SelectValue placeholder="Class Mode" /></SelectTrigger>
                <SelectContent>
                  {chosen ? (
                    // Fees set by the admin for this intake.
                    (["inperson", "online"] as const).filter(offers).map((m) => (
                      <SelectItem key={m} value={m}>{MODE_LABEL[m]}{fee(m) !== null ? ` (${formatRwf(fee(m))})` : ""}</SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="inperson">In-person</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>

              <Button type="submit" disabled={loading} className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90 font-bold text-base" size="lg">
                {loading ? "Submitting..." : "Submit Registration"}
              </Button>
            </form>

            <p className="text-xs text-muted-foreground mt-4 text-center">
              After registering, we'll contact you via WhatsApp to confirm and arrange payment.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Register;
