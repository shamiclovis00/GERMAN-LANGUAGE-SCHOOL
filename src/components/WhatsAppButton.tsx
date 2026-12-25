import { MessageCircle } from "lucide-react";

const WhatsAppButton = () => (
  <a
    href="https://wa.me/250798378927"
    target="_blank"
    rel="noopener noreferrer"
    className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-[hsl(142,70%,40%)] text-white rounded-full pl-4 pr-5 py-3 shadow-elevated hover:scale-105 transition-transform font-semibold text-sm"
    aria-label="Chat on WhatsApp"
  >
    <MessageCircle className="w-5 h-5" />
    <span className="hidden sm:inline">Chat with us</span>
  </a>
);

export default WhatsAppButton;
