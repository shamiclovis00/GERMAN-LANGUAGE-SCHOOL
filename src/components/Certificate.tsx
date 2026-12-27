import { CERTIFICATE_DISCLAIMER } from "@/config/site";
import { useState } from "react";
import { Award, Download, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { downloadCertificatePng, downloadCertificateSvg, type CertificateRow } from "@/lib/certificate";

/** Certificates officially issued to the signed-in student (status = issued). */
export const IssuedCertificates = ({ certificates }: { certificates: CertificateRow[] }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  if (certificates.length === 0) return null;

  const png = async (c: CertificateRow) => {
    setBusy(c.id);
    try {
      await downloadCertificatePng(c);
    } catch (e) {
      toast({ title: "Download failed", description: e instanceof Error ? e.message : "Please try the SVG version.", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-gradient-to-r from-secondary/20 to-primary/10 border-2 border-secondary/30 rounded-xl p-6 mt-6 mb-6">
      <h3 className="font-display font-bold text-foreground flex items-center gap-2 mb-4">
        <Award className="w-6 h-6 text-secondary" /> Your certificates
      </h3>
      <ul className="space-y-3">
        {certificates.map((c) => (
          <li key={c.id} className="bg-card rounded-lg p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-foreground">Level {c.level} German Course</p>
              <p className="text-xs text-muted-foreground break-all">
                No. {c.verification_code} · Issued {c.issued_at ? new Date(c.issued_at).toLocaleDateString() : "—"}
              </p>
              <Link to={`/verify?code=${encodeURIComponent(c.verification_code)}`} className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1">
                <ShieldCheck className="w-3 h-3" /> Verification page
              </Link>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button size="sm" aria-label={`Download level ${c.level} certificate as PNG`} onClick={() => png(c)} disabled={busy === c.id} className="bg-secondary text-secondary-foreground hover:bg-secondary/90">
                <Download className="w-4 h-4 mr-1" /> PNG
              </Button>
              <Button size="sm" variant="outline" onClick={() => downloadCertificateSvg(c)} aria-label={`Download level ${c.level} certificate as SVG`}>
                SVG
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground mt-3">{CERTIFICATE_DISCLAIMER}</p>
    </div>
  );
};

/** Shown when a student's scores are high enough but no certificate has been issued yet. */
export const CertificateEligibility = ({ level, avgScore }: { level: string; avgScore: number }) => (
  <div className="bg-secondary/10 border-2 border-secondary/30 rounded-xl p-6 mt-6 mb-6 flex items-center gap-4">
    <Award className="w-10 h-10 text-secondary shrink-0" />
    <div>
      <h3 className="font-display font-bold text-foreground">Great work!</h3>
      <p className="text-sm text-muted-foreground">
        Your average is {avgScore}%. Your teacher will review your progress and issue your <strong>{level}</strong> certificate when you have completed the course.
      </p>
    </div>
  </div>
);
