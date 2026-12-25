import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

/**
 * Landing page for the password-reset email. Supabase signs the visitor in
 * with a short-lived recovery session from the link; they then choose a new password.
 */
const ResetPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true);
    });
    // Give the link a moment to be processed before saying it is invalid.
    const t = setTimeout(() => setReady((r) => r ?? false), 3000);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast({ title: "Passwords do not match", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast({ title: "Could not update password", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Password updated", description: "You are now signed in." });
    navigate("/dashboard");
  };

  return (
    <div className="pt-16 min-h-screen bg-background flex items-center justify-center">
      <div className="w-full max-w-md mx-4 bg-card rounded-xl p-8 shadow-elevated">
        <div className="text-center mb-6">
          <KeyRound className="w-10 h-10 text-primary mx-auto mb-3" />
          <h1 className="font-display text-3xl font-bold text-foreground mb-2">Choose a new password</h1>
        </div>
        {ready === null ? (
          <p className="text-center text-muted-foreground">Checking your reset link…</p>
        ) : ready === false ? (
          <div className="text-center">
            <p className="text-muted-foreground mb-4">This reset link is invalid or has expired.</p>
            <Link to="/login" className="text-primary hover:underline">Request a new link</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Input type="password" placeholder="New password" aria-label="New password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Input type="password" placeholder="Confirm new password" aria-label="Confirm new password" autoComplete="new-password" minLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <Button type="submit" disabled={saving} className="w-full font-bold" size="lg">
              {saving ? "Saving…" : "Update password"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
