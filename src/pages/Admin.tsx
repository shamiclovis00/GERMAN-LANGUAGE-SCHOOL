import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useIsAdmin } from "@/hooks/use-is-admin";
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

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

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
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) fetchRegistrations();
  }, [isAdmin, fetchRegistrations]);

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

  if (authLoading || (user && isAdmin === null)) {
    return <div className="pt-16 min-h-screen flex items-center justify-center text-muted-foreground">Checking access…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) {
    return (
      <div className="pt-16 min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <ShieldAlert className="w-12 h-12 text-accent mx-auto mb-4" />
          <h1 className="font-display text-2xl font-bold text-foreground mb-2">Admins only</h1>
          <p className="text-muted-foreground">
            Your account ({user.email}) does not have admin access. Ask the school administrator to grant it.
          </p>
        </div>
      </div>
    );
  }

  const counts = STATUSES.map((s) => ({ status: s, count: registrations.filter((r) => r.status === s).length }));

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-12">
        <div className="container mx-auto px-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-1">Admin Dashboard</h1>
            <p className="text-primary-foreground/70">Manage student registrations</p>
          </div>
          <Button
            variant="outline"
            onClick={fetchRegistrations}
            disabled={loading}
            className="border-primary-foreground/30 text-primary-foreground bg-transparent hover:bg-primary-foreground/10"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </section>

      <section className="py-10">
        <div className="container mx-auto px-4">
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
            ) : (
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
                  {registrations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell className="font-medium">{r.full_name}</TableCell>
                      <TableCell>
                        <a href={`mailto:${r.email}`} className="block text-primary hover:underline">{r.email}</a>
                        <a href={`tel:${r.phone}`} className="block text-muted-foreground hover:text-foreground">{r.phone}</a>
                      </TableCell>
                      <TableCell>{r.level}</TableCell>
                      <TableCell>{timeLabel[r.preferred_time] ?? r.preferred_time}</TableCell>
                      <TableCell>{modeLabel[r.class_mode] ?? r.class_mode}</TableCell>
                      <TableCell>
                        <Badge className={`capitalize ${statusStyle[r.status] ?? ""}`}>{r.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <Select value={r.status} onValueChange={(v) => updateStatus(r, v)} disabled={savingId === r.id}>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUSES.map((s) => (
                              <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
