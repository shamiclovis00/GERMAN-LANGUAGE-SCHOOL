import { useState } from "react";
import { Award, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface CertificateProps {
  level: string;
  fullName: string;
  avgScore: number;
}

const generateCertificatePDF = (fullName: string, level: string) => {
  const width = 842;
  const height = 595;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1a1a2e"/>
          <stop offset="100%" stop-color="#16213e"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)"/>
      <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="8" fill="none" stroke="#c9a84c" stroke-width="3"/>
      <rect x="30" y="30" width="${width - 60}" height="${height - 60}" rx="6" fill="none" stroke="#c9a84c" stroke-width="1" opacity="0.5"/>
      
      <text x="${width / 2}" y="100" font-family="Georgia, serif" font-size="18" fill="#c9a84c" text-anchor="middle" letter-spacing="6">GERMAN LANGUAGE SCHOOL M&amp;K</text>
      <text x="${width / 2}" y="170" font-family="Georgia, serif" font-size="36" fill="#ffffff" text-anchor="middle" letter-spacing="3">CERTIFICATE</text>
      <text x="${width / 2}" y="205" font-family="Georgia, serif" font-size="16" fill="#c9a84c" text-anchor="middle">OF COMPLETION</text>
      
      <text x="${width / 2}" y="260" font-family="Arial, sans-serif" font-size="14" fill="#aaaaaa" text-anchor="middle">This certifies that</text>
      <text x="${width / 2}" y="310" font-family="Georgia, serif" font-size="32" fill="#ffffff" text-anchor="middle" font-weight="bold">${escapeXml(fullName)}</text>
      <line x1="220" y1="325" x2="622" y2="325" stroke="#c9a84c" stroke-width="1" opacity="0.6"/>
      
      <text x="${width / 2}" y="370" font-family="Arial, sans-serif" font-size="14" fill="#aaaaaa" text-anchor="middle">has successfully completed the</text>
      <text x="${width / 2}" y="410" font-family="Georgia, serif" font-size="28" fill="#c9a84c" text-anchor="middle" font-weight="bold">Level ${escapeXml(level)} German Course</text>
      
      <text x="${width / 2}" y="460" font-family="Arial, sans-serif" font-size="12" fill="#888888" text-anchor="middle">Musanze &amp; Kigali, Rwanda</text>
      
      <text x="200" y="530" font-family="Arial, sans-serif" font-size="11" fill="#aaaaaa" text-anchor="middle">Date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</text>
      <line x1="120" y1="540" x2="280" y2="540" stroke="#c9a84c" stroke-width="0.5"/>
      
      <text x="640" y="530" font-family="Georgia, serif" font-size="14" fill="#c9a84c" text-anchor="middle" font-style="italic">Director</text>
      <line x1="560" y1="540" x2="720" y2="540" stroke="#c9a84c" stroke-width="0.5"/>
    </svg>
  `;

  const blob = new Blob([svg], { type: "image/svg+xml" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Certificate_${level}_${fullName.replace(/\s+/g, "_")}.svg`;
  a.click();
  URL.revokeObjectURL(url);
};

const escapeXml = (str: string) =>
  str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const Certificate = ({ level, fullName, avgScore }: CertificateProps) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);

  const handleDownload = async () => {
    if (!user) return;

    // Save certificate record
    if (!saved) {
      const { error } = await supabase.from("certificates").insert({
        user_id: user.id,
        level,
        full_name: fullName,
      });
      if (!error) setSaved(true);
    }

    generateCertificatePDF(fullName, level);
    toast({ title: "Certificate downloaded!", description: `Your ${level} completion certificate has been saved.` });
  };

  if (avgScore < 70) return null;

  return (
    <div className="bg-gradient-to-r from-secondary/20 to-primary/10 border-2 border-secondary/30 rounded-xl p-6 mt-6">
      <div className="flex items-center gap-4">
        <Award className="w-10 h-10 text-secondary shrink-0" />
        <div className="flex-1">
          <h3 className="font-display font-bold text-foreground">🎉 Congratulations!</h3>
          <p className="text-sm text-muted-foreground">
            You've scored {avgScore}% average — you qualify for your <strong>{level}</strong> certificate!
          </p>
        </div>
        <Button onClick={handleDownload} className="bg-secondary text-secondary-foreground hover:bg-secondary/90 shrink-0">
          <Download className="w-4 h-4 mr-2" /> Download
        </Button>
      </div>
    </div>
  );
};

export default Certificate;
