import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Copy, RefreshCw, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { verifyUrl, type CertificateRow } from "@/lib/certificate";

const statusStyle: Record<string, string> = {
  issued: "bg-green-100 text-green-800 hover:bg-green-100",
  revoked: "bg-red-100 text-red-800 hover:bg-red-100",
  unverified: "bg-amber-100 text-amber-800 hover:bg-amber-100",
};

const FILTERS = ["all", "issued", "unverified", "revoked"] as const;

export default function CertificatesPanel({ reloadKey = 0 }: { reloadKey?: number }) {
  const { toast } = useToast();
  const [certs, setCerts] = useState<CertificateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase.from("certificates").select("*").order("issued_at", { ascending: false });
    if (error) setLoadError(error.message);
    else setCerts(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const replace = (row: CertificateRow) => setCerts((prev) => prev.map((c) => (c.id === row.id ? row : c)));

  const reissue = async (c: CertificateRow) => {
    setBusy(c.id);
    const { data, error } = await supabase.rpc("issue_certificate", { _student: c.user_id, _level: c.level });
    setBusy(null);
    if (error || !data) {
      toast({ title: "Could not issue certificate", description: error?.message ?? "Unknown error", variant: "destructive" });
      return;
    }
    replace(data);
    toast({ title: "Certificate issued", description: `${c.full_name} · ${c.level} · No. ${data.verification_code}` });
  };

  const revoke = async (c: CertificateRow) => {
    setBusy(c.id);
    const { data, error } = await supabase.rpc("revoke_certificate", { _certificate: c.id });
    setBusy(null);
    if (error || !data) {
      toast({ title: "Could not revoke certificate", description: error?.message ?? "Unknown error", variant: "destructive" });
      return;
    }
    replace(data);
    toast({ title: "Certificate revoked", description: `${c.full_name} · ${c.level}. The verify page now shows it as revoked.` });
  };

  const copyLink = async (c: CertificateRow) => {
    try {
      await navigator.clipboard.writeText(verifyUrl(c.verification_code));
      toast({ title: "Verify link copied" });
    } catch {
      toast({ title: "Copy failed", description: verifyUrl(c.verification_code) });
    }
  };

  const shown = useMemo(() => (filter === "all" ? certs : certs.filter((c) => c.status === filter)), [certs, filter]);
  const unverified = certs.filter((c) => c.status === "unverified").length;

  const actions = (c: CertificateRow, full = false) => (
    <div className={`flex gap-2 ${full ? "flex-wrap" : ""}`}>
      {c.status === "issued" ? (
        <Button size="sm" variant="outline" className="h-8 text-destructive" disabled={busy === c.id} onClick={() => revoke(c)}>
          <Ban className="w-3.5 h-3.5 mr-1" /> Revoke
        </Button>
      ) : (
        <Button size="sm" className="h-8 bg-secondary text-secondary-foreground hover:bg-secondary/90" disabled={busy === c.id} onClick={() => reissue(c)}>
          <RotateCcw className="w-3.5 h-3.5 mr-1" /> {c.status === "unverified" ? "Approve & issue" : "Re-issue"}
        </Button>
      )}
      {c.status !== "unverified" && (
        <Button size="sm" variant="outline" className="h-8" onClick={() => copyLink(c)} aria-label={`Copy verify link for ${c.full_name}`}>
          <Copy className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );

  const badge = (c: CertificateRow) => <Badge className={`capitalize ${statusStyle[c.status] ?? ""}`}>{c.status}</Badge>;

  return (
    <div>
      {unverified > 0 && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>{unverified}</strong> certificate{unverified === 1 ? " was" : "s were"} created by students under the old system and {unverified === 1 ? "is" : "are"} marked <strong>unverified</strong>.
          Students cannot see or download them. Review each one and choose <em>Approve &amp; issue</em> if it is deserved; it then gets a new certificate number.
        </div>
      )}
      <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
        <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <SelectTrigger className="w-44 h-9" aria-label="Filter certificates">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((f) => (
              <SelectItem key={f} value={f} className="capitalize">{f === "all" ? "All certificates" : f}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="bg-card rounded-xl shadow-card overflow-hidden">
        {loadError ? (
          <div className="p-8 text-center">
            <p className="text-destructive font-medium mb-3">Could not load certificates: {loadError}</p>
            <Button onClick={load}>Try again</Button>
          </div>
        ) : loading && certs.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">Loading certificates…</p>
        ) : shown.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground">No certificates{filter !== "all" ? ` with status “${filter}”` : " yet"}. Issue one from the Students tab.</p>
        ) : (
          <>
            <ul className="md:hidden divide-y divide-border">
              {shown.map((c) => (
                <li key={c.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{c.full_name}</p>
                      <p className="text-xs text-muted-foreground">Level {c.level} · {c.issued_at ? new Date(c.issued_at).toLocaleDateString() : "—"}</p>
                    </div>
                    {badge(c)}
                  </div>
                  <p className="text-xs font-mono text-muted-foreground break-all">{c.verification_code}</p>
                  {actions(c, true)}
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Number</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.full_name}</TableCell>
                      <TableCell>{c.level}</TableCell>
                      <TableCell className="font-mono text-xs">{c.verification_code}</TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{c.issued_at ? new Date(c.issued_at).toLocaleDateString() : "—"}</TableCell>
                      <TableCell>{badge(c)}</TableCell>
                      <TableCell>{actions(c)}</TableCell>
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
