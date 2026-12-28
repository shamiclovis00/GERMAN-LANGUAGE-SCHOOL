import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Tables } from "@/integrations/supabase/types";

type Registration = Tables<"registrations">;

const STATUSES = ["pending", "approved", "rejected"] as const;

const statusStyle: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 hover:bg-amber-100",
  approved: "bg-green-100 text-green-800 hover:bg-green-100",
  rejected: "bg-red-100 text-red-800 hover:bg-red-100",
};

const timeLabel: Record<string, string> = { morning: "Morning", evening: "Evening", weekend: "Weekend" };
const modeLabel: Record<string, string> = { inperson: "In-person", online: "Online" };

export default function RegistrationsPanel() {
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [names, setNames] = useState<Record<string, string>>({});
  const [intakeNames, setIntakeNames] = useState<Record<string, string>>({});

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase
      .from("registrations")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Error fetching registrations:", error);
      setLoadError(error.message);
    } else {
      setRegistrations(data ?? []);
      // Names of the admins who changed statuses (admins can read all profiles).
      const ids = [...new Set((data ?? []).map((r) => r.status_changed_by).filter((x): x is string => !!x))];
      if (ids.length) {
        const { data: people } = await supabase.from("profiles").select("id, full_name").in("id", ids);
        setNames(Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name || "Admin"])));
      }
      // Intake names (only once the intakes feature exists; otherwise this quietly returns nothing).
      const { data: ints } = await supabase.from("intakes").select("id, name");
      setIntakeNames(Object.fromEntries((ints ?? []).map((i) => [i.id, i.name])));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchRegistrations();
  }, [fetchRegistrations]);

  const updateStatus = async (reg: Registration, status: string) => {
    if (status === reg.status) return;
    setSavingId(reg.id);
    // .select() returns the changed rows, so a silently blocked update (0 rows) is caught too.
    const { data, error } = await supabase
      .from("registrations")
      .update({ status })
      .eq("id", reg.id)
      .select();
    setSavingId(null);

    if (error || !data?.length) {
      console.error("Error updating status:", error);
      toast({
        title: "Could not update status",
        description: error?.message ?? "The change was not saved. Check that your account has admin rights.",
        variant: "destructive",
      });
      return;
    }
    setRegistrations((prev) => prev.map((r) => (r.id === reg.id ? data[0] : r)));
    toast({ title: "Status updated", description: `${reg.full_name} is now ${status}.` });
  };

  const statusPicker = (r: Registration, className = "") => (
    <Select value={r.status} onValueChange={(v) => updateStatus(r, v)} disabled={savingId === r.id}>
      <SelectTrigger className={`h-9 ${className}`} aria-label={`Change status for ${r.full_name}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const statusBadge = (r: Registration) => (
    <div>
      <Badge className={`capitalize ${statusStyle[r.status] ?? ""}`}>{r.status}</Badge>
      {r.status_changed_at && (
        <p className="text-[11px] text-muted-foreground mt-1 whitespace-nowrap">
          by {r.status_changed_by ? names[r.status_changed_by] ?? "admin" : "system"} · {new Date(r.status_changed_at).toLocaleDateString()}
        </p>
      )}
    </div>
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return registrations.filter(
      (r) =>
        (filter === "all" || r.status === filter) &&
        (!q || `${r.full_name} ${r.email} ${r.phone} ${r.level}`.toLowerCase().includes(q)),
    );
  }, [registrations, query, filter]);

  const counts = STATUSES.map((s) => ({ status: s, count: registrations.filter((r) => r.status === s).length }));

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, phone, level" className="pl-9" aria-label="Search registrations" />
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="sm:w-40 h-10" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((st) => (
                <SelectItem key={st} value={st} className="capitalize">{st}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" size="sm" onClick={fetchRegistrations} disabled={loading} className="self-end sm:self-auto">
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <div className="bg-card rounded-xl p-5 shadow-card">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="font-display text-3xl font-bold text-foreground">{registrations.length}</p>
        </div>
        {counts.map(({ status, count }) => (
          <div key={status} className="bg-card rounded-xl p-5 shadow-card">
            <p className="text-sm text-muted-foreground capitalize">{status}</p>
            <p className="font-display text-3xl font-bold text-foreground">{count}</p>
          </div>
        ))}
      </div>

      <div className="bg-card rounded-xl shadow-card overflow-hidden">
        {loadError ? (
          <div className="p-8 text-center">
            <p className="text-destructive font-medium mb-3">Could not load registrations: {loadError}</p>
            <Button onClick={fetchRegistrations}>Try again</Button>
          </div>
        ) : loading && registrations.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">Loading registrations…</p>
        ) : registrations.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">No registrations yet.</p>
        ) : shown.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">No registrations match your search.</p>
        ) : (
          <>
          {/* Phones: one card per registration */}
          <ul className="md:hidden divide-y divide-border">
            {shown.map((r) => (
              <li key={r.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{r.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}
                    </p>
                  </div>
                  {statusBadge(r)}
                </div>
                <div className="text-sm space-y-0.5 min-w-0">
                  <a href={`mailto:${r.email}`} className="block text-primary hover:underline break-all">{r.email}</a>
                  <a href={`tel:${r.phone}`} className="block text-muted-foreground">{r.phone}</a>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-muted px-2.5 py-1 font-medium text-foreground">{r.level}</span>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{timeLabel[r.preferred_time] ?? r.preferred_time}</span>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{modeLabel[r.class_mode] ?? r.class_mode}</span>
                  {r.intake_id && intakeNames[r.intake_id] && <span className="rounded-full bg-secondary/20 px-2.5 py-1 text-foreground">{intakeNames[r.intake_id]}</span>}
                </div>
                {statusPicker(r, "w-full")}
              </li>
            ))}
          </ul>

          {/* Tablets and desktops: table */}
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Level</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[150px]">Change status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="font-medium">{r.full_name}</TableCell>
                  <TableCell>
                    <a href={`mailto:${r.email}`} className="block text-primary hover:underline">{r.email}</a>
                    <a href={`tel:${r.phone}`} className="block text-muted-foreground hover:text-foreground">{r.phone}</a>
                  </TableCell>
                  <TableCell>
                    {r.level}
                    {r.intake_id && intakeNames[r.intake_id] && <span className="block text-xs text-muted-foreground">{intakeNames[r.intake_id]}</span>}
                  </TableCell>
                  <TableCell>{timeLabel[r.preferred_time] ?? r.preferred_time}</TableCell>
                  <TableCell>{modeLabel[r.class_mode] ?? r.class_mode}</TableCell>
                  <TableCell>{statusBadge(r)}</TableCell>
                  <TableCell>{statusPicker(r)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
