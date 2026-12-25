import { motion } from "framer-motion";
import { Phone, Mail, MapPin, Clock, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { WHATSAPP_NUMBER } from "@/config/site";

const Contact = () => {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = [
      "Hello German Language School M&K,",
      "",
      form.message.trim(),
      "",
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      form.phone.trim() ? `Phone: ${form.phone.trim()}` : null,
    ].filter((line) => line !== null).join("\n");
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (!win) window.location.href = url;
    toast({ title: "Opening WhatsApp…", description: "Press send in WhatsApp to deliver your message to our team." });
  };

  return (
    <div className="pt-16 min-h-screen">
      <section className="bg-hero-gradient py-24">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
            Contact Us
          </motion.h1>
          <p className="text-primary-foreground/80 text-lg">We'd love to hear from you. Reach out anytime!</p>
        </div>
      </section>

      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="grid md:grid-cols-2 gap-12 max-w-5xl mx-auto">
            {/* Contact Info */}
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-8">Get In Touch</h2>
              <div className="space-y-6">
                {[
                  { icon: Phone, label: "Call Us", value: "+250 790 400 073", href: "tel:+250790400073" },
                  { icon: MessageCircle, label: "WhatsApp", value: "+250 798 378 927", href: "https://wa.me/250798378927" },
                  { icon: Mail, label: "Email", value: "info@germanlanguageschool.rw", href: "mailto:info@germanlanguageschool.rw" },
                  { icon: Clock, label: "Hours", value: "Mon–Fri: 8AM–6PM, Sat: 9AM–3PM", href: null },
                ].map((item) => (
                  <div key={item.label} className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                      <item.icon className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">{item.label}</p>
                      {item.href ? (
                        <a href={item.href} className="font-semibold text-foreground hover:text-primary transition-colors">{item.value}</a>
                      ) : (
                        <p className="font-semibold text-foreground">{item.value}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-10 space-y-4">
                <h3 className="font-display text-lg font-bold text-foreground">Our Branches</h3>
                {[
                  { city: "Kigali Branch (Kabeza)", detail: "Opposite Kanombe Sector Office" },
                  { city: "Musanze Branch", detail: "Opposite GOICO" },
                ].map((b) => (
                  <div key={b.city} className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-foreground">{b.city}</p>
                      <p className="text-sm text-muted-foreground">{b.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Form */}
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground mb-8">Send a Message</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input placeholder="Your Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                <Input type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                <Input type="tel" placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                <Textarea placeholder="Your Message" rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required />
                <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold" size="lg">
                  Send via WhatsApp
                </Button>
                <p className="text-xs text-muted-foreground text-center">
                  Your message opens in WhatsApp, ready to send to our team.
                </p>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Contact;
