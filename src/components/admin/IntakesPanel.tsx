import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Megaphone, Pencil, Plus, RefreshCw, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isMissingTable, kigaliToday } from "@/lib/classes";
import { MODE_LABEL, formatIntakeDate, formatRwf, resetOpenIntakesCache } from "@/lib/intakes";
import SetupNotice from "@/components/admin/SetupNotice";

interface Intake {
  id: string;
  name: string;
  starts_on: string;
  registration_closes_on: string | null;
  ends_on?: string | null;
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
  registration_closes_on: string;
  starts_on: string;
  ends_on: string;
  fee_inperson: string;
  fee_online: string;
};
const MODES = ["inperson", "online", "hybrid"] as const;
/** The two class types the form sets fees for. */
const FORM_MODES = ["inperson", "online"] as const;
const emptyDraft = (): Draft => ({ name: "", registration_closes_on: "", starts_on: "", ends_on: "", fee_inperson: "", fee_online: "" });
const statusStyle: Record<string, string> = {
  open: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100",
  draft: "bg-amber-100 text-amber-800 hover:bg-amber-100",
  closed: "bg-muted text-muted-foreground hover:bg-muted",
};
/** "130,000" / "130000" / "" -> 130000 | null | NaN (invalid) */
const parseFee = (s: string): number | null => {
  const clean = s.replace(/[\s,]/g, "");
  if (!clean) return null;
  return /^\d+$/.test(clean) ? Number(clean) : NaN;
};

function validate(d: Draft): string | null {
  if (!d.name.trim()) return 'Give the intake a name, e.g. "January 2027 intake".';
  if (!d.registration_closes_on) return "Choose the registration deadline.";
  if (!d.starts_on) return "Choose the starting date.";
  if (!d.ends_on) return "Choose the ending date.";
  if (d.registration_closes_on > d.starts_on) return "The registration deadline must be on or before the starting date.";
  if (d.ends_on < d.starts_on) return "The ending date must be on or after the starting date.";
  for (const m of FORM_MODES) {
    const f = parseFee(d[`fee_${m}`]);
    if (Number.isNaN(f)) return `The ${MODE_LABEL[m].toLowerCase()} fee must be a whole number of francs.`;
    if (f !== null && f > 10_000_000) return `The ${MODE_LABEL[m].toLowerCase()} fee looks too large.`;
  }
  if (FORM_MODES.every((m) => parseFee(d[`fee_${m}`]) === null)) return "Enter at least one fee (in-person or online).";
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
    const fee_inperson = parseFee(draft.fee_inperson);
    const fee_online = parseFee(draft.fee_online);
    const row = {
      name: draft.name.trim(),
      registration_closes_on: draft.registration_closes_on,
      starts_on: draft.starts_on,
      ends_on: draft.ends_on,
      fee_inperson,
      fee_online,
      // The class types offered are the ones with a fee.
      class_modes: FORM_MODES.filter((m) => (m === "inperson" ? fee_inperson : fee_online) !== null),
      // New intakes start as drafts; open them from the card.
      ...(draft.id ? {} : { status: "draft" }),
    };
    const res = draft.id
      ? await supabase.from("intakes").update(row).eq("id", draft.id).select("id")
      : await supabase.from("intakes").insert(row).select("id");
    setSaving(false);
    if (res.error || !res.data?.length) {
      toast({ title: "Could not save the intake", description: res.error?.message ?? "The database did not accept the change.", variant: "destructive" });
      return;
    }
    toast({ title: draft.id ? "Intake updated" : "Intake created", description: draft.id ? row.name : `${row.name} is saved as a draft. Set it to Open to announce it on the website.` });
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
      registration_closes_on: i.registration_closes_on ?? "",
      starts_on: i.starts_on,
      ends_on: i.ends_on ?? "",
      fee_inperson: i.fee_inperson?.toString() ?? "",
      fee_online: i.fee_online?.toString() ?? "",
    });

  if (notSetUp) return <SetupNotice feature="Intakes" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-foreground">Intakes</h2>
          <p className="text-sm text-muted-foreground">Deadlines, dates and fees. The next open intake is announced on the website.</p>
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
            const fees = MODES.filter((m) => i[`fee_${m}`] != null);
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
                    <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {formatIntakeDate(i.starts_on)}{i.ends_on ? ` – ${formatIntakeDate(i.ends_on)}` : ""}
                  </li>
                  {i.registration_closes_on && <li>Register by {formatIntakeDate(i.registration_closes_on)}</li>}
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
            <DialogDescription>Dates and fees are shown publicly once you set the intake to Open.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="intake-name">Intake name</Label>
                <Input id="intake-name" value={draft.name} maxLength={120} placeholder="e.g. January 2027 intake" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="intake-deadline">Registration deadline</Label>
                <Input id="intake-deadline" type="date" value={draft.registration_closes_on} max={draft.starts_on || undefined} onChange={(e) => setDraft({ ...draft, registration_closes_on: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="intake-start">Starting date</Label>
                  <Input id="intake-start" type="date" value={draft.starts_on} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="intake-end">Ending date</Label>
                  <Input id="intake-end" type="date" value={draft.ends_on} min={draft.starts_on || undefined} onChange={(e) => setDraft({ ...draft, ends_on: e.target.value })} />
                </div>
              </div>
              <fieldset>
                <legend className="text-sm font-medium mb-1.5">Fee (RWF)</legend>
                <div className="grid grid-cols-2 gap-3">
                  {FORM_MODES.map((m) => (
                    <div key={m}>
                      <Label htmlFor={`intake-fee-${m}`} className="text-xs text-muted-foreground">{MODE_LABEL[m]}</Label>
                      <Input
                        id={`intake-fee-${m}`}
                        inputMode="numeric"
                        aria-label={`${MODE_LABEL[m]} fee in RWF`}
                        placeholder={m === "inperson" ? "e.g. 130000" : "e.g. 60000"}
                        value={draft[`fee_${m}`]}
                        onChange={(e) => setDraft({ ...draft, [`fee_${m}`]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Leave one empty if this intake doesn't offer that class type.</p>
              </fieldset>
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
