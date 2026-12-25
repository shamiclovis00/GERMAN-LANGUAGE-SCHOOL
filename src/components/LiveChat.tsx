import { useState, useEffect, useRef } from "react";
import { MessageCircle, Send, X, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";

interface ChatMessage {
  id: string;
  user_id: string;
  message: string;
  is_admin: boolean;
  created_at: string;
}

const LiveChat = () => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !open) return;

    const fetchMessages = async () => {
      const { data } = await supabase
        .from("chat_messages")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });
      setMessages(data || []);
    };
    fetchMessages();

    const channel = supabase
      .channel("chat-" + user.id)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const m = payload.new as ChatMessage;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !user) return;
    setSending(true);
    setSendError(null);
    const { data, error } = await supabase
      .from("chat_messages")
      .insert({ user_id: user.id, message: input.trim(), is_admin: false })
      .select()
      .single();
    if (error) {
      setSendError("Message not sent. Please try again.");
    } else {
      setInput("");
      if (data) setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
    }
    setSending(false);
  };

  return (
    <>
      {/* Chat toggle button - positioned above WhatsApp */}
      <button
        onClick={() => setOpen(!open)}
        className="fixed bottom-20 right-6 z-50 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-elevated flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Live chat"
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-36 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm sm:w-96 bg-card rounded-xl shadow-elevated border border-border overflow-hidden flex flex-col"
            style={{ maxHeight: "70vh" }}
          >
            {/* Header */}
            <div className="bg-primary p-4">
              <h3 className="font-display font-bold text-primary-foreground text-sm">💬 Live Support</h3>
              <p className="text-primary-foreground/70 text-xs">GERMAN LANGUAGE SCHOOL</p>
            </div>

            {!user ? (
              <div className="p-6 text-center">
                <MessageCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground mb-4">Sign in to chat with our support team</p>
                <Link to="/login">
                  <Button size="sm" className="bg-primary text-primary-foreground">
                    <LogIn className="w-4 h-4 mr-2" /> Sign In
                  </Button>
                </Link>
              </div>
            ) : (
              <>
                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[200px] max-h-[350px]">
                  {messages.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-8">
                      👋 Send a message and our team will reply!
                    </p>
                  )}
                  {messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.is_admin ? "justify-start" : "justify-end"}`}>
                      <div
                        className={`max-w-[80%] px-3 py-2 rounded-xl text-sm ${
                          msg.is_admin
                            ? "bg-muted text-foreground rounded-bl-none"
                            : "bg-primary text-primary-foreground rounded-br-none"
                        }`}
                      >
                        {msg.is_admin && <p className="text-[10px] font-bold text-primary mb-0.5">Admin</p>}
                        <p>{msg.message}</p>
                        <p className={`text-[10px] mt-1 ${msg.is_admin ? "text-muted-foreground" : "text-primary-foreground/60"}`}>
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>

                {sendError && <p role="alert" className="px-3 pt-2 text-xs text-destructive">{sendError}</p>}
                {/* Input */}
                <form onSubmit={sendMessage} className="p-3 border-t border-border flex gap-2">
                  <Input
                    placeholder="Type a message..."
                    aria-label="Message"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className="text-sm"
                    disabled={sending}
                  />
                  <Button type="submit" size="icon" aria-label="Send message" disabled={sending || !input.trim()} className="shrink-0 bg-primary text-primary-foreground">
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default LiveChat;
