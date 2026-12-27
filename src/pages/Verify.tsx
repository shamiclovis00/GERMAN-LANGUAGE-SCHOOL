import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ShieldCheck, ShieldX, ShieldAlert, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { CERTIFICATE_DISCLAIMER } from "@/config/site";

type Result =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "valid" | "revoked"; full_name: string; level: string; issued_at: string | null }
  | { state: "unverified"; level: string }
  | { state: "not_found" }
  | { state: "error"; message: string };

const Verify = () => {
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [result, setResult] = useState<Result>({ state: "idle" });

  const check = useCallback(async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setResult({ state: "loading" });
    const { data, error } = await supabase.rpc("verify_certificate", { _code: trimmed });
    if (error) return setResult({ state: "error", message: error.message });
    const row = data?.[0];
    if (!row) return setResult({ state: "not_found" });
    if (row.status === "unverified") return setResult({ state: "unverified", level: row.level });
    setResult({ state: row.status === "issued" ? "valid" : "revoked", full_name: row.full_name ?? "", level: row.level, issued_at: row.issued_at });
  }, []);

  useEffect(() => {
    const initial = params.get("code");
    if (initial) check(initial);
    // run once for a code in the link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParams(code.trim() ? { code: code.trim() } : {});
    check(code);
  };

  return (
    <div className="pt-16 min-h-screen">
      <section className="bg-hero-gradient py-20">
        <div className="container mx-auto px-4">
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
            Verify a Certificate
          </motion.h1>
          <p className="text-primary-foreground/80 text-lg">Check that a German Language School certificate is genuine.</p>
        </div>
      </section>

      <section className="py-16 bg-background">
        <div className="container mx-auto px-4 max-w-xl">
          <form onSubmit={onSubmit} className="bg-card rounded-xl p-6 shadow-elevated flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="e.g. GLS-2026-3F9A0C12BD"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="Certificate number"
              className="uppercase placeholder:normal-case"
              required
            />
            <Button type="submit" disabled={result.state === "loading"} className="bg-primary text-primary-foreground shrink-0">
              <Search className="w-4 h-4 mr-2" /> {result.state === "loading" ? "Checking…" : "Verify"}
            </Button>
          </form>

          <div className="mt-8" aria-live="polite">
            {result.state === "valid" && (
              <div className="rounded-xl border-2 border-green-500/40 bg-green-50 p-6 text-center">
                <ShieldCheck className="w-12 h-12 text-green-600 mx-auto mb-3" />
                <p className="font-display text-xl font-bold text-green-800 mb-4">Valid certificate</p>
                <p className="text-foreground"><span className="text-muted-foreground">Awarded to</span> <strong>{result.full_name}</strong></p>
                <p className="text-foreground"><span className="text-muted-foreground">Level</span> <strong>{result.level}</strong> German Course</p>
                <p className="text-foreground"><span className="text-muted-foreground">Issued</span> <strong>{result.issued_at ? new Date(result.issued_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "—"}</strong></p>
              </div>
            )}
            {result.state === "revoked" && (
              <div className="rounded-xl border-2 border-amber-500/40 bg-amber-50 p-6 text-center">
                <ShieldAlert className="w-12 h-12 text-amber-600 mx-auto mb-3" />
                <p className="font-display text-xl font-bold text-amber-800 mb-2">This certificate has been revoked</p>
                <p className="text-sm text-muted-foreground">It was issued to {result.full_name} (Level {result.level}) but is no longer valid.</p>
              </div>
            )}
            {result.state === "unverified" && (
              <div className="rounded-xl border-2 border-amber-500/40 bg-amber-50 p-6 text-center">
                <ShieldAlert className="w-12 h-12 text-amber-600 mx-auto mb-3" />
                <p className="font-display text-xl font-bold text-amber-800 mb-2">Not officially issued</p>
                <p className="text-sm text-muted-foreground">
                  This Level {result.level} certificate was created by the old website and has not been approved by the school. It is not valid unless the school re-issues it.
                </p>
              </div>
            )}
            {result.state === "not_found" && (
              <div className="rounded-xl border-2 border-red-500/40 bg-red-50 p-6 text-center">
                <ShieldX className="w-12 h-12 text-red-600 mx-auto mb-3" />
                <p className="font-display text-xl font-bold text-red-800 mb-2">No certificate found</p>
                <p className="text-sm text-muted-foreground">Check the number and try again, or contact the school.</p>
              </div>
            )}
            {result.state === "error" && (
              <p className="text-center text-destructive">Could not check right now: {result.message}</p>
            )}
          </div>
          <p className="mt-10 text-xs text-muted-foreground text-center">{CERTIFICATE_DISCLAIMER} Only the student's name, level and issue date are shown.</p>
        </div>
      </section>
    </div>
  );
};

export default Verify;
