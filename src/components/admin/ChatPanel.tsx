import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, MessageCircle, RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Message = Tables<"chat_messages">;

interface Conversation {
  studentId: string;
  name: string;
  email: string;
  last: Message;
  unread: number;
}

const time = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" });
};

/** Admin inbox: every student conversation, unread counts, replies in real time. */
const ChatPanel = ({ onUnreadChange }: { onUnreadChange?: (n: number) => void }) => {
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [people, setPeople] = useState<Record<string, { name: string; email: string }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [msgs, profiles, regs] = await Promise.all([
      supabase.from("chat_messages").select("*").order("created_at", { ascending: true }),
      supabase.from("profiles").select("id, full_name"),
      supabase.from("registrations").select("user_id, email, full_name").not("user_id", "is", null),
    ]);
    if (msgs.error) setError(msgs.error.message);
    else setMessages(msgs.data ?? []);
    const contact = new Map((regs.data ?? []).map((r) => [r.user_id as string, r]));
    setPeople(
      Object.fromEntries(
        (profiles.data ?? []).map((p) => [p.id, { name: p.full_name || contact.get(p.id)?.full_name || "Student", email: contact.get(p.id)?.email ?? "" }]),
      ),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("admin-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        const m = payload.new as Message;
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_messages" }, (payload) => {
        const m = payload.new as Message;
        setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const conversations = useMemo<Conversation[]>(() => {
    const map = new Map<string, Conversation>();
    for (const m of messages) {
      const c = map.get(m.user_id) ?? { studentId: m.user_id, name: people[m.user_id]?.name ?? "Student", email: people[m.user_id]?.email ?? "", last: m, unread: 0 };
      c.last = m;
      if (!m.is_admin && !m.read_by_admin_at) c.unread++;
      map.set(m.user_id, c);
    }
    return [...map.values()].sort((a, b) => b.last.created_at.localeCompare(a.last.created_at));
  }, [messages, people]);

  const totalUnread = conversations.reduce((n, c) => n + c.unread, 0);
  useEffect(() => onUnreadChange?.(totalUnread), [totalUnread, onUnreadChange]);

  const thread = useMemo(() => messages.filter((m) => m.user_id === active), [messages, active]);
  const current = conversations.find((c) => c.studentId === active);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [thread.length, active]);

  // Opening a conversation marks it read (server-side, admins only).
  useEffect(() => {
    if (!active || !current?.unread) return;
    supabase.rpc("mark_conversation_read", { _student: active }).then(({ error: e }) => {
      if (!e) {
        const now = new Date().toISOString();
        setMessages((prev) => prev.map((m) => (m.user_id === active && !m.is_admin && !m.read_by_admin_at ? { ...m, read_by_admin_at: now } : m)));
      }
    });
  }, [active, current?.unread]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !reply.trim()) return;
    setSending(true);
    const { data, error: err } = await supabase
      .from("chat_messages")
      .insert({ user_id: active, message: reply.trim(), is_admin: true })
      .select()
      .single();
    setSending(false);
    if (err) {
      toast({ title: "Reply not sent", description: err.message, variant: "destructive" });
      return;
    }
    setReply("");
    if (data) setMessages((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]));
  };

  return (
    <div className="bg-card rounded-xl shadow-card overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h2 className="font-display font-bold text-foreground">
          Live chat {totalUnread > 0 && <span className="ml-2 text-xs bg-accent text-accent-foreground px-2 py-0.5 rounded-full align-middle">{totalUnread} unread</span>}
        </h2>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {error ? (
        <p className="p-8 text-center text-destructive">Could not load messages: {error}</p>
      ) : loading && messages.length === 0 ? (
        <p className="p-8 text-center text-muted-foreground">Loading conversations…</p>
      ) : conversations.length === 0 ? (
        <div className="p-10 text-center text-muted-foreground">
          <MessageCircle className="w-10 h-10 mx-auto mb-3" />
          No conversations yet. Messages students send from the chat button appear here.
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[18rem_1fr] md:h-[32rem]">
          {/* Conversation list (hidden on phones while a conversation is open) */}
          <ul className={`${active ? "hidden md:block" : ""} md:border-r border-border overflow-y-auto`} aria-label="Conversations">
            {conversations.map((c) => (
              <li key={c.studentId}>
                <button
                  type="button"
                  onClick={() => setActive(c.studentId)}
                  aria-current={active === c.studentId}
                  className={`w-full text-left px-4 py-3 border-b border-border hover:bg-muted transition-colors ${active === c.studentId ? "bg-muted" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate ${c.unread ? "font-bold text-foreground" : "font-medium text-foreground"}`}>{c.name}</span>
                    <span className="text-[11px] text-muted-foreground shrink-0">{time(c.last.created_at)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground truncate">
                      {c.last.is_admin ? "You: " : ""}
                      {c.last.message}
                    </span>
                    {c.unread > 0 && (
                      <span className="text-[11px] bg-accent text-accent-foreground rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center shrink-0" aria-label={`${c.unread} unread`}>
                        {c.unread}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {/* Thread */}
          <div className={`${active ? "flex" : "hidden md:flex"} flex-col h-[70vh] md:h-auto min-h-0`}>
            {!current ? (
              <p className="m-auto text-muted-foreground text-sm">Select a conversation</p>
            ) : (
              <>
                <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
                  <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setActive(null)} aria-label="Back to conversations">
                    <ArrowLeft className="w-4 h-4" />
                  </Button>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground truncate">{current.name}</p>
                    {current.email && <p className="text-xs text-muted-foreground truncate">{current.email}</p>}
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
                  {thread.map((m) => (
                    <div key={m.id} className={`flex ${m.is_admin ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] px-3 py-2 rounded-xl text-sm ${m.is_admin ? "bg-primary text-primary-foreground rounded-br-none" : "bg-muted text-foreground rounded-bl-none"}`}>
                        <p className="whitespace-pre-wrap break-words">{m.message}</p>
                        <p className={`text-[10px] mt-1 ${m.is_admin ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                          {new Date(m.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>
                <form onSubmit={send} className="p-3 border-t border-border flex gap-2">
                  <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Reply to ${current.name}`} aria-label="Reply" disabled={sending} />
                  <Button type="submit" disabled={sending || !reply.trim()} aria-label="Send reply" className="shrink-0">
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPanel;
