import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Pencil, Plus, RefreshCw, VideoOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isMissingTable } from "@/lib/classes";
import { LESSON_LEVELS, levelLabel, parseYouTubeId, youtubeThumb } from "@/lib/lessons";
import SetupNotice from "@/components/admin/SetupNotice";

interface Lesson {
  id: string;
  title: string;
  topic: string;
  level: string;
  youtube_id: string | null;
  assessment_id: string | null;
  status: string;
  sort_order: number;
}
type Draft = { id?: string; title: string; topic: string; level: string; video: string; status: string; statusTouched?: boolean };
const emptyDraft = (): Draft => ({ title: "", topic: "", level: "A1", video: "", status: "published" });

function validate(d: Draft): string | null {
  if (!d.title.trim()) return "Give the lesson a title.";
  if (d.title.trim().length > 120) return "The title is too long (120 characters at most).";
  if (!d.topic.trim()) return "Give the lesson a topic, e.g. \"Basic Grammar\".";
  if (d.topic.trim().length > 60) return "The topic is too long (60 characters at most).";
  if (d.video.trim() && !parseYouTubeId(d.video)) return "That doesn't look like a YouTube link. Copy the link from YouTube's Share button.";
  if (d.status === "published" && !d.video.trim()) return "Add the YouTube link before publishing, or save it as Hidden.";
  return null;
}

export default function LessonsPanel() {
  const { toast } = useToast();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("lessons")
      .select("id, title, topic, level, youtube_id, assessment_id, status, sort_order")
      .order("sort_order")
      .order("created_at");
    if (isMissingTable(err)) {
      setNotSetUp(true);
      setLoading(false);
      return;
    }
    setNotSetUp(false);
    if (err) setError(err.message);
    setLessons((data as Lesson[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const topics = useMemo(() => [...new Set(lessons.map((l) => l.topic))].sort(), [lessons]);
  const needVideo = lessons.filter((l) => !l.youtube_id).length;
  const previewId = draft ? parseYouTubeId(draft.video) : null;

  const friendly = (msg: string, code?: string) =>
    code === "23505" || /lessons_title_key/.test(msg) ? "A lesson with this title already exists." : msg;

  const save = async () => {
    if (!draft) return;
    const problem = validate(draft);
    if (problem) {
      toast({ title: "Check the lesson", description: problem, variant: "destructive" });
      return;
    }
    setSaving(true);
    const row = {
      title: draft.title.trim(),
      topic: draft.topic.trim(),
      level: draft.level,
      youtube_id: draft.video.trim() ? parseYouTubeId(draft.video) : null,
      status: draft.status,
    };
    const res = draft.id
      ? await supabase.from("lessons").update(row).eq("id", draft.id).select("id")
      : await supabase
          .from("lessons")
          .insert({ ...row, sort_order: Math.min(1_000_000, Math.max(0, ...lessons.map((l) => l.sort_order)) + 10) })
          .select("id");
    setSaving(false);
    if (res.error || !res.data?.length) {
      toast({ title: "Could not save the lesson", description: res.error ? friendly(res.error.message, res.error.code) : "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({
      title: draft.id ? "Lesson updated" : "Lesson added",
      description:
        row.status === "published"
          ? `${row.title} is on the Lessons page.`
          : `${row.title} is saved but hidden from visitors${row.youtube_id ? ". Click Publish to show it." : "."}`,
    });
    setDraft(null);
    await load();
  };

  const setStatus = async (l: Lesson, status: string) => {
    if (status === "published" && !l.youtube_id) {
      toast({ title: "Add a video first", description: `Edit "${l.title}" and paste its YouTube link, then publish it.`, variant: "destructive" });
      return;
    }
    setBusy(l.id);
    const { data, error: err } = await supabase.from("lessons").update({ status }).eq("id", l.id).select("id");
    setBusy(null);
    if (err || !data?.length) {
      toast({ title: "Could not change the lesson", description: err?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: status === "published" ? "Lesson published" : "Lesson hidden", description: l.title });
    await load();
  };

  const move = async (index: number, dir: -1 | 1) => {
    const other = index + dir;
    if (other < 0 || other >= lessons.length) return;
    const a = lessons[index];
    const b = lessons[other];
    let changes: { id: string; sort_order: number }[];
    if (a.sort_order !== b.sort_order) {
      // Swap the two positions: only these two lessons change.
      changes = [
        { id: a.id, sort_order: b.sort_order },
        { id: b.id, sort_order: a.sort_order },
      ];
    } else {
      // Same position number (rare): renumber 10, 20, 30… and save only what changed.
      const order = [...lessons];
      [order[index], order[other]] = [order[other], order[index]];
      changes = order.map((l, k) => ({ id: l.id, sort_order: (k + 1) * 10 })).filter((c) => lessons.find((l) => l.id === c.id)?.sort_order !== c.sort_order);
    }
    setBusy(lessons[index].id);
    for (const c of changes) {
      const { error: err } = await supabase.from("lessons").update({ sort_order: c.sort_order }).eq("id", c.id);
      if (err) {
        toast({ title: "Could not change the order", description: err.message, variant: "destructive" });
        break;
      }
    }
    setBusy(null);
    await load();
  };

  if (notSetUp) return <SetupNotice feature="Lessons" />;

  return (
    <section className="space-y-4" aria-labelledby="lessons-admin-title">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="lessons-admin-title" className="font-display text-xl font-bold text-foreground">Lessons</h2>
          <p className="text-sm text-muted-foreground">Videos on the Lessons page. Only published lessons are shown to visitors.</p>
        </div>
        <div className="flex flex-wrap gap-2 self-end sm:self-auto">
          <Button variant="outline" size="sm" asChild>
            <a href="/lessons" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4 mr-1" aria-hidden="true" /> View page
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} aria-hidden="true" /> Refresh
          </Button>
          <Button size="sm" onClick={() => setDraft(emptyDraft())}>
            <Plus className="w-4 h-4 mr-1" aria-hidden="true" /> New lesson
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">Could not load lessons: {error}</p>}
      {!loading && needVideo > 0 && (
        <p className="flex gap-2 text-sm bg-amber-50 text-amber-900 border border-amber-200 rounded-lg p-3">
          <VideoOff className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {needVideo} lesson{needVideo === 1 ? " needs" : "s need"} a YouTube link before {needVideo === 1 ? "it" : "they"} can be published.
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : lessons.length === 0 ? (
        <div className="bg-card rounded-xl shadow-card p-6 text-center">
          <p className="text-foreground font-medium mb-1">No lessons yet</p>
          <p className="text-sm text-muted-foreground mb-4">Add a lesson with a YouTube link to show it on the Lessons page.</p>
          <Button onClick={() => setDraft(emptyDraft())}>
            <Plus className="w-4 h-4 mr-1" aria-hidden="true" /> New lesson
          </Button>
        </div>
      ) : (
        <ol className="space-y-3">
          {lessons.map((l, i) => (
            <li key={l.id} aria-label={`Lesson ${l.title}`} className="bg-card rounded-xl shadow-card p-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-24 sm:w-28 aspect-video rounded-md overflow-hidden bg-muted shrink-0 flex items-center justify-center">
                  {l.youtube_id ? (
                    <img src={youtubeThumb(l.youtube_id)} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <VideoOff className="w-5 h-5 text-muted-foreground" aria-label="No video" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground break-words">{l.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.topic} · {levelLabel(l.level)}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <Badge className={l.status === "published" ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" : "bg-muted text-muted-foreground hover:bg-muted"}>
                      {l.status === "published" ? "Published" : "Hidden"}
                    </Badge>
                    {!l.youtube_id && <Badge variant="outline">No video</Badge>}
                    {l.assessment_id && <Badge variant="outline">Quiz</Badge>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 self-end sm:self-auto">
                <Button variant="ghost" size="icon" aria-label={`Move ${l.title} up`} disabled={i === 0 || busy !== null} onClick={() => move(i, -1)}>
                  <ArrowUp className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Move ${l.title} down`} disabled={i === lessons.length - 1 || busy !== null} onClick={() => move(i, 1)}>
                  <ArrowDown className="w-4 h-4" />
                </Button>
                {l.status === "published" ? (
                  <Button variant="outline" size="sm" className="hover:bg-muted hover:text-foreground" disabled={busy !== null} onClick={() => setStatus(l, "hidden")} aria-label={`Hide ${l.title}`}>
                    <EyeOff className="w-4 h-4 mr-1" aria-hidden="true" /> Hide
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className="hover:bg-muted hover:text-foreground" disabled={busy !== null} onClick={() => setStatus(l, "published")} aria-label={`Publish ${l.title}`}>
                    <Eye className="w-4 h-4 mr-1" aria-hidden="true" /> Publish
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${l.title}`}
                  onClick={() => setDraft({ id: l.id, title: l.title, topic: l.topic, level: l.level, video: l.youtube_id ? `https://youtu.be/${l.youtube_id}` : "", status: l.status })}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit lesson" : "New lesson"}</DialogTitle>
            <DialogDescription>Paste the link from YouTube's Share button.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="lesson-title">Title</Label>
                <Input id="lesson-title" value={draft.title} maxLength={120} placeholder="e.g. Articles: der, die, das" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <div>
                  <Label htmlFor="lesson-topic">Topic</Label>
                  <Input id="lesson-topic" list="lesson-topics" value={draft.topic} maxLength={60} placeholder="e.g. Basic Grammar" onChange={(e) => setDraft({ ...draft, topic: e.target.value })} />
                  <datalist id="lesson-topics">
                    {topics.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <Label htmlFor="lesson-level">Level</Label>
                  <Select value={draft.level} onValueChange={(v) => setDraft({ ...draft, level: v })}>
                    <SelectTrigger id="lesson-level" className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LESSON_LEVELS.map((lv) => (
                        <SelectItem key={lv} value={lv}>
                          {levelLabel(lv)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="lesson-video">YouTube link</Label>
                <Input
                  id="lesson-video"
                  value={draft.video}
                  placeholder="https://youtu.be/…"
                  onChange={(e) => {
                    const video = e.target.value;
                    // Adding a video to a hidden lesson usually means "show it": switch to Published unless the admin chose otherwise.
                    const publish = !draft.statusTouched && draft.status === "hidden" && !!parseYouTubeId(video);
                    setDraft({ ...draft, video, ...(publish ? { status: "published" } : {}) });
                  }}
                />
                {draft.video.trim() && !previewId && <p className="text-xs text-destructive mt-1">That doesn't look like a YouTube link.</p>}
                {previewId && (
                  <img src={youtubeThumb(previewId)} alt="Video preview" className="mt-2 w-full max-w-xs aspect-video object-cover rounded-md border border-border" />
                )}
              </div>
              <div>
                <Label htmlFor="lesson-status">Show on the Lessons page?</Label>
                <Select value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: v, statusTouched: true })}>
                  <SelectTrigger id="lesson-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Published (visible)</SelectItem>
                    <SelectItem value="hidden">Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Saving…" : draft?.id ? "Save changes" : "Add lesson"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
