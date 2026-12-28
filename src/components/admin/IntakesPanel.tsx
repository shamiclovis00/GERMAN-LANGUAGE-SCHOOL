import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Megaphone, Pencil, Plus, RefreshCw, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LEVELS, isMissingTable, kigaliToday } from "@/lib/classes";
import { MODE_LABEL, formatIntakeDate, formatRwf, resetOpenIntakesCache } from "@/lib/intakes";
import SetupNotice from "@/components/admin/SetupNotice";

interface Intake {
  id: string;
  name: string;
  starts_on: string;
  registration_closes_on: string | null;
  levels: string[];
  class_modes: string[];
  fee_inperson: number | null;
  fee_online: number | null;
  fee_hybrid: number | null;
  status: string;
  public_note: string | null;
  notes: string | null;
}
interface RegLite {
  intake_id: string | null;
  full_name: string;
  status: string;
}

type Draft = {
  id?: string;
  name: string;
  starts_on: string;
  registration_closes_on: string;
  levels: string[];
  class_modes: string[];
  fee_inperson: string;
  fee_online: string;
  fee_hybrid: string;
  status: string;
  public_note: string;
  notes: string;
};
const MODES = ["inperson", "online", "hybrid"] as const;
const emptyDraft = (): Draft => ({
  name: "",
  starts_on: "",
  registration_closes_on: "",
  levels: [],
  class_modes: [],
  fee_inperson: "",
  fee_online: "",
  fee_hybrid: "",
  status: "draft",
  public_note: "",
  notes: "",
});
const statusStyle: Record<string, string> = {
  open: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100",
  draft: "bg-amber-100 text-amber-800 hover:bg-amber-100",
  closed: "bg-muted text-muted-foreground hover:bg-muted",
};
const STATUS_HELP: Record<string, string> = {
  draft: "Draft: only you see it.",
  open: "Open: shown on the website and selectable when registering (until the deadline or start date).",
  closed: "Closed: hidden from the website; registrations stay linked.",
};

/** "130,000" / "130000" / "" -> 130000 | null | NaN (invalid) */
const parseFee = (s: string): number | null => {
  const clean = s.replace(/[\s,]/g, "");
  if (!clean) return null;
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

function validate(d: Draft): string | null {
  if (!d.name.trim()) return "Give the intake a name, e.g. \"January 2027 intake\".";
  if (!d.starts_on) return "Choose the start date.";
  if (d.registration_closes_on && d.registration_closes_on > d.starts_on) return "The registration deadline must be on or before the start date.";
  for (const m of MODES) {
    const f = parseFee(d[`fee_${m}`]);
    if (Number.isNaN(f)) return `The ${MODE_LABEL[m].toLowerCase()} fee must be a whole number of francs.`;
    if (f !== null && f > 10_000_000) return `The ${MODE_LABEL[m].toLowerCase()} fee looks too large.`;
  }
  return null;
}

export default function IntakesPanel({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [intakes, setIntakes] = useState<Intake[]>([]);
  const [regs, setRegs] = useState<RegLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notSetUp, setNotSetUp] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [openList, setOpenList] = useState<string | null>(null);
  const today = kigaliToday();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const i = await supabase.from("intakes").select("*").order("starts_on", { ascending: false });
    if (isMissingTable(i.error)) {
      setNotSetUp(true);
      setLoading(false);
      return;
    }
    setNotSetUp(false);
    const r = await supabase.from("registrations").select("intake_id, full_name, status").not("intake_id", "is", null);
    const err = i.error ?? r.error;
    if (err) setError(err.message);
    setIntakes((i.data as Intake[]) ?? []);
    setRegs((r.data as RegLite[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const regsBy = useMemo(() => {
    const m = new Map<string, RegLite[]>();
    for (const r of regs) if (r.intake_id) m.set(r.intake_id, [...(m.get(r.intake_id) ?? []), r]);
    return m;
  }, [regs]);

  const liveId = useMemo(() => {
    const live = intakes
      .filter((i) => i.status === "open" && i.starts_on >= today && (!i.registration_closes_on || i.registration_closes_on >= today))
      .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
    return live[0]?.id ?? null;
  }, [intakes, today]);

  const afterChange = async () => {
    resetOpenIntakesCache();
    await load();
    onChanged?.();
  };

  const save = async () => {
    if (!draft) return;
    const problem = validate(draft);
    if (problem) {
      toast({ title: "Check the form", description: problem, variant: "destructive" });
      return;
    }
    setSaving(true);
    const row = {
      name: draft.name.trim(),
      starts_on: draft.starts_on,
      registration_closes_on: draft.registration_closes_on || null,
      levels: LEVELS.filter((l) => draft.levels.includes(l)),
      class_modes: MODES.filter((m) => draft.class_modes.includes(m)),
      fee_inperson: parseFee(draft.fee_inperson),
      fee_online: parseFee(draft.fee_online),
      fee_hybrid: parseFee(draft.fee_hybrid),
      status: draft.status,
      public_note: draft.public_note.trim() || null,
      notes: draft.notes.trim() || null,
    };
    const res = draft.id
      ? await supabase.from("intakes").update(row).eq("id", draft.id).select("id")
      : await supabase.from("intakes").insert(row).select("id");
    setSaving(false);
    if (res.error || !res.data?.length) {
      toast({ title: "Could not save the intake", description: res.error?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: draft.id ? "Intake updated" : "Intake created", description: `${row.name}${row.status === "open" ? " is open on the website." : row.status === "draft" ? " is saved as a draft (not public yet)." : " is closed."}` });
    setDraft(null);
    await afterChange();
  };

  const setStatus = async (i: Intake, status: string) => {
    if (status === i.status) return;
    setBusy(i.id);
    const { data, error: err } = await supabase.from("intakes").update({ status }).eq("id", i.id).select("id");
    setBusy(null);
    if (err || !data?.length) {
      toast({ title: "Could not change status", description: err?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: `Intake ${status === "open" ? "opened" : status === "closed" ? "closed" : "set to draft"}`, description: i.name });
    await afterChange();
  };

  const edit = (i: Intake) =>
    setDraft({
      id: i.id,
      name: i.name,
      starts_on: i.starts_on,
      registration_closes_on: i.registration_closes_on ?? "",
      levels: i.levels ?? [],
      class_modes: i.class_modes ?? [],
      fee_inperson: i.fee_inperson?.toString() ?? "",
      fee_online: i.fee_online?.toString() ?? "",
      fee_hybrid: i.fee_hybrid?.toString() ?? "",
      status: i.status,
      public_note: i.public_note ?? "",
      notes: i.notes ?? "",
    });

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  if (notSetUp) return <SetupNotice feature="Intakes" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">Intakes</h2>
          <p className="text-sm text-muted-foreground">Start dates, deadlines and fees. The next open intake is announced on the website.</p>
        </div>
        <div className="flex gap-2 self-end sm:self-auto">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button size="sm" onClick={() => setDraft(emptyDraft())}>
            <Plus className="w-4 h-4 mr-1" /> New intake
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">Could not load everything: {error}</p>}

      {!loading && (
        <p className="flex gap-2 text-sm bg-blue-50 text-blue-900 border border-blue-200 rounded-lg p-3">
          <Megaphone className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {liveId
            ? `On the website now: ${intakes.find((i) => i.id === liveId)?.name}.`
            : "No intake is announced on the website. Open an upcoming intake to show it in the banner, on the homepage and on the Register page."}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : intakes.length === 0 ? (
        <div className="bg-card rounded-xl shadow-card p-6 text-center">
          <p className="text-foreground font-medium mb-1">No intakes yet</p>
          <p className="text-sm text-muted-foreground mb-4">Create one, set its fees, and open it when you are ready to announce it.</p>
          <Button onClick={() => setDraft(emptyDraft())}>
            <Plus className="w-4 h-4 mr-1" /> New intake
          </Button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {intakes.map((i) => {
            const list = regsBy.get(i.id) ?? [];
            const pending = list.filter((r) => r.status === "pending").length;
            const started = i.starts_on < today;
            const deadlinePassed = !!i.registration_closes_on && i.registration_closes_on < today;
            const fees = MODES.filter((m) => i[`fee_${m}`] !== null);
            return (
              <article key={i.id} className="bg-card rounded-xl shadow-card p-4 sm:p-5" aria-label={`Intake ${i.name}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-foreground break-words">{i.name}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <Badge className={`capitalize ${statusStyle[i.status] ?? ""}`}>{i.status}</Badge>
                      {i.id === liveId && <Badge className="bg-secondary text-secondary-foreground hover:bg-secondary">On website</Badge>}
                      {i.status === "open" && i.id !== liveId && (started || deadlinePassed) && (
                        <Badge variant="outline">{started ? "Started — not shown" : "Deadline passed — not shown"}</Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" aria-label={`Edit ${i.name}`} onClick={() => edit(i)}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                </div>
                <ul className="text-sm text-muted-foreground space-y-1 mb-3">
                  <li className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" /> Starts {formatIntakeDate(i.starts_on)}
                    {i.registration_closes_on && ` · register by ${formatIntakeDate(i.registration_closes_on)}`}
                  </li>
                  <li>Levels: {i.levels.length ? i.levels.join(", ") : "all"} · {i.class_modes.length ? i.class_modes.map((m) => MODE_LABEL[m] ?? m).join(", ") : "all class types"}</li>
                  <li className="text-foreground">
                    Fees: {fees.length ? fees.map((m) => `${MODE_LABEL[m]} ${formatRwf(i[`fee_${m}`])}`).join(" · ") : <span className="text-muted-foreground">not set</span>}
                  </li>
                </ul>
                {i.public_note && <p className="text-xs text-muted-foreground mb-1 break-words">Public note: {i.public_note}</p>}
                {i.notes && <p className="text-xs text-muted-foreground mb-3 whitespace-pre-line break-words">Private: {i.notes}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setOpenList(openList === i.id ? null : i.id)} aria-expanded={openList === i.id} disabled={list.length === 0}>
                    <Users className="w-4 h-4 mr-1" /> {list.length} registration{list.length === 1 ? "" : "s"}{pending ? ` (${pending} pending)` : ""}
                  </Button>
                  <Select value={i.status} onValueChange={(v) => setStatus(i, v)} disabled={busy === i.id}>
                    <SelectTrigger className="w-32 h-9" aria-label={`Change status for ${i.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {openList === i.id && list.length > 0 && (
                  <ul className="mt-3 border-t border-border pt-2 text-sm divide-y divide-border">
                    {list.map((r, k) => (
                      <li key={k} className="py-1.5 flex justify-between gap-2">
                        <span className="break-words">{r.full_name}</span>
                        <span className="text-xs capitalize text-muted-foreground">{r.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit intake" : "New intake"}</DialogTitle>
            <DialogDescription>Fees you enter here are shown publicly while the intake is open.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="intake-name">Name</Label>
                <Input id="intake-name" value={draft.name} maxLength={120} placeholder="e.g. January 2027 intake" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="intake-start">Start date</Label>
                  <Input id="intake-start" type="date" value={draft.starts_on} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="intake-deadline">Register by (optional)</Label>
                  <Input id="intake-deadline" type="date" value={draft.registration_closes_on} max={draft.starts_on || undefined} onChange={(e) => setDraft({ ...draft, registration_closes_on: e.target.value })} />
                </div>
              </div>
              <fieldset>
                <legend className="text-sm font-medium mb-1.5">Levels (none selected = all)</legend>
                <div className="flex flex-wrap gap-1.5">
                  {LEVELS.map((l) => (
                    <Button key={l} type="button" size="sm" variant={draft.levels.includes(l) ? "default" : "outline"} aria-pressed={draft.levels.includes(l)} onClick={() => setDraft({ ...draft, levels: toggle(draft.levels, l) })}>
                      {l}
                    </Button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-sm font-medium mb-1.5">Class types and fees (RWF)</legend>
                <div className="space-y-2">
                  {MODES.map((m) => {
                    const on = draft.class_modes.includes(m);
                    return (
                      <div key={m} className="flex items-center gap-2">
                        <Button type="button" size="sm" className="w-28" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => setDraft({ ...draft, class_modes: toggle(draft.class_modes, m) })}>
                          {MODE_LABEL[m]}
                        </Button>
                        <Input
                          inputMode="numeric"
                          aria-label={`${MODE_LABEL[m]} fee in RWF`}
                          placeholder="Fee, e.g. 130000"
                          value={draft[`fee_${m}`]}
                          onChange={(e) => setDraft({ ...draft, [`fee_${m}`]: e.target.value })}
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Leave a fee empty to not show it. No type selected = all types offered.</p>
              </fieldset>
              <div>
                <Label htmlFor="intake-status">Status</Label>
                <Select value={draft.status} onValueChange={(v) => setDraft({ ...draft, status: v })}>
                  <SelectTrigger id="intake-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">{STATUS_HELP[draft.status]}</p>
              </div>
              <div>
                <Label htmlFor="intake-public">Public note (optional, shown on the Register page)</Label>
                <Input id="intake-public" value={draft.public_note} maxLength={500} placeholder="e.g. Classes start on Monday at 8:00" onChange={(e) => setDraft({ ...draft, public_note: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="intake-notes">Private notes (only you see these)</Label>
                <Textarea id="intake-notes" value={draft.notes} maxLength={2000} rows={3} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : draft?.id ? "Save changes" : "Create intake"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
