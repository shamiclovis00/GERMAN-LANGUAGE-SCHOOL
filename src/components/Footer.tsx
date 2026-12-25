import { Link } from "react-router-dom";
import { Phone, Mail, MapPin } from "lucide-react";
import logo from "@/assets/logo.jpeg";

const Footer = () => (
  <footer className="bg-navy-deep text-primary-foreground">
    <div className="container mx-auto px-4 py-16">
      <div className="grid md:grid-cols-4 gap-10">
        <div>
          <div className="flex items-center gap-3 mb-4">
            <img src={logo} alt="German Language School" className="w-12 h-12 rounded-lg object-cover" />
            <span className="font-display font-bold text-xl">German Language School</span>
          </div>
          <p className="text-primary-foreground/70 text-sm leading-relaxed">
            Learn German with confidence. Professional courses from A1 to B2 in Kigali and Musanze.
          </p>
        </div>

        <div>
          <h4 className="font-display font-bold text-lg mb-4">Quick Links</h4>
          <div className="flex flex-col gap-2">
            {[
              { to: "/", label: "Home" },
              { to: "/courses", label: "Courses" },
              { to: "/lessons", label: "Lessons" },
              { to: "/teachers", label: "Teachers" },
              { to: "/verify", label: "Verify Certificate" },
              { to: "/register", label: "Register" },
              { to: "/contact", label: "Contact" },
            ].map((l) => (
              <Link key={l.to} to={l.to} className="text-primary-foreground/70 hover:text-secondary text-sm transition-colors">
                {l.label}
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h4 className="font-display font-bold text-lg mb-4">Contact</h4>
          <div className="space-y-3 text-sm text-primary-foreground/70">
            <a href="tel:+250790400073" className="flex items-center gap-2 hover:text-secondary transition-colors">
              <Phone className="w-4 h-4 text-secondary" /> +250 790 400 073
            </a>
            <a href="https://wa.me/250798378927" className="flex items-center gap-2 hover:text-secondary transition-colors">
              <Phone className="w-4 h-4 text-secondary" /> WhatsApp: +250 798 378 927
            </a>
            <a href="mailto:germanlanguageschoolkm@gmail.com" className="flex items-center gap-2 hover:text-secondary transition-colors">
              <Mail className="w-4 h-4 text-secondary" /> germanlanguageschoolkm@gmail.com
            </a>
          </div>
        </div>

        <div>
          <h4 className="font-display font-bold text-lg mb-4">Social Media</h4>
          <div className="flex flex-col gap-2 text-sm">
            <a href="https://www.facebook.com/profile.php?id=61577419661786" target="_blank" rel="noopener noreferrer" className="text-primary-foreground/70 hover:text-secondary transition-colors">
              📘 Facebook
            </a>
            <a href="https://www.instagram.com/german_language_school_mk?igsh=b2EyZHhkOTVtOHBk" target="_blank" rel="noopener noreferrer" className="text-primary-foreground/70 hover:text-secondary transition-colors">
              📸 Instagram
            </a>
            <a href="https://tiktok.com/@german_language_school_m&k" target="_blank" rel="noopener noreferrer" className="text-primary-foreground/70 hover:text-secondary transition-colors">
              🎵 TikTok
            </a>
          </div>
        </div>
      </div>

      {/* Maps Section */}
      <div className="mt-12 pt-10 border-t border-primary-foreground/10">
        <h4 className="font-display font-bold text-xl mb-6 text-center">Our Locations</h4>
        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-5 h-5 text-secondary" />
              <h5 className="font-display font-bold text-lg">Kigali Branch (Kabeza)</h5>
            </div>
            <p className="text-primary-foreground/60 text-sm mb-3">Opposite Kanombe Sector Office</p>
            <div className="rounded-xl overflow-hidden shadow-elevated aspect-video bg-primary-foreground/5">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3987.4!2d30.12!3d-1.97!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2sKabeza%2C+Kigali!5e0!3m2!1sen!2srw!4v1"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Kigali Branch Map"
              />
            </div>
            <a href="https://www.google.com/maps/search/?api=1&query=Kanombe+Sector+Office+Kabeza+Kigali" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-sm text-secondary hover:underline">
              Open in Google Maps
            </a>
          </div>
          <div>
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-5 h-5 text-secondary" />
              <h5 className="font-display font-bold text-lg">Musanze Branch</h5>
            </div>
            <p className="text-primary-foreground/60 text-sm mb-3">Opposite GOICO</p>
            <div className="rounded-xl overflow-hidden shadow-elevated aspect-video bg-primary-foreground/5">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3987.4!2d29.63!3d-1.50!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2sMusanze!5e0!3m2!1sen!2srw!4v1"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="Musanze Branch Map"
              />
            </div>
            <a href="https://www.google.com/maps/search/?api=1&query=GOICO+Musanze" target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-sm text-secondary hover:underline">
              Open in Google Maps
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-primary-foreground/10 mt-12 pt-6 flex flex-col md:flex-row justify-between items-center gap-4">
        <p className="text-primary-foreground/50 text-sm">© {new Date().getFullYear()} German Language School — Kigali & Musanze Branch. All rights reserved.</p>
        <p className="text-primary-foreground/50 text-sm">@german_language_school_m&k</p>
      </div>
    </div>
  </footer>
);

export default Footer;
