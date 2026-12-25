import { SITE_URL } from "@/config/site";
import type { Tables } from "@/integrations/supabase/types";

export type CertificateRow = Tables<"certificates">;

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;

export const verifyUrl = (code: string) => `${SITE_URL}/verify?code=${encodeURIComponent(code)}`;

const escapeXml = (str: string) =>
  str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const W = 842;
const H = 595;

export const certificateSvg = (cert: Pick<CertificateRow, "full_name" | "level" | "issued_at" | "verification_code">) => {
  const issued = new Date(cert.issued_at ?? Date.now()).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const url = verifyUrl(cert.verification_code);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1a1a2e"/>
      <stop offset="100%" stop-color="#16213e"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect x="20" y="20" width="${W - 40}" height="${H - 40}" rx="8" fill="none" stroke="#c9a84c" stroke-width="3"/>
  <rect x="30" y="30" width="${W - 60}" height="${H - 60}" rx="6" fill="none" stroke="#c9a84c" stroke-width="1" opacity="0.5"/>
  <text x="${W / 2}" y="95" font-family="Georgia, serif" font-size="18" fill="#c9a84c" text-anchor="middle" letter-spacing="6">GERMAN LANGUAGE SCHOOL</text>
  <text x="${W / 2}" y="160" font-family="Georgia, serif" font-size="36" fill="#ffffff" text-anchor="middle" letter-spacing="3">CERTIFICATE</text>
  <text x="${W / 2}" y="193" font-family="Georgia, serif" font-size="16" fill="#c9a84c" text-anchor="middle">OF COMPLETION</text>
  <text x="${W / 2}" y="245" font-family="Arial, sans-serif" font-size="14" fill="#aaaaaa" text-anchor="middle">This certifies that</text>
  <text x="${W / 2}" y="292" font-family="Georgia, serif" font-size="32" fill="#ffffff" text-anchor="middle" font-weight="bold">${escapeXml(cert.full_name)}</text>
  <line x1="220" y1="307" x2="622" y2="307" stroke="#c9a84c" stroke-width="1" opacity="0.6"/>
  <text x="${W / 2}" y="348" font-family="Arial, sans-serif" font-size="14" fill="#aaaaaa" text-anchor="middle">has successfully completed the</text>
  <text x="${W / 2}" y="386" font-family="Georgia, serif" font-size="28" fill="#c9a84c" text-anchor="middle" font-weight="bold">Level ${escapeXml(cert.level)} German Course</text>
  <text x="${W / 2}" y="425" font-family="Arial, sans-serif" font-size="12" fill="#888888" text-anchor="middle">Musanze &amp; Kigali, Rwanda</text>
  <text x="200" y="500" font-family="Arial, sans-serif" font-size="11" fill="#aaaaaa" text-anchor="middle">Issued: ${escapeXml(issued)}</text>
  <line x1="120" y1="510" x2="280" y2="510" stroke="#c9a84c" stroke-width="0.5"/>
  <text x="640" y="500" font-family="Georgia, serif" font-size="14" fill="#c9a84c" text-anchor="middle" font-style="italic">Director</text>
  <line x1="560" y1="510" x2="720" y2="510" stroke="#c9a84c" stroke-width="0.5"/>
  <text x="${W / 2}" y="535" font-family="Arial, sans-serif" font-size="11" fill="#c9a84c" text-anchor="middle" letter-spacing="1">Certificate No. ${escapeXml(cert.verification_code)}</text>
  <text x="${W / 2}" y="550" font-family="Arial, sans-serif" font-size="9" fill="#888888" text-anchor="middle">Verify at ${escapeXml(url)}</text>
  <text x="${W / 2}" y="562" font-family="Arial, sans-serif" font-size="8" fill="#777777" text-anchor="middle">Internal school certificate. Not a Goethe-Institut, ÖSD or telc examination certificate.</text>
</svg>`;
};

const fileBase = (cert: Pick<CertificateRow, "full_name" | "level">) =>
  `Certificate_${cert.level}_${cert.full_name.replace(/[^\p{L}\p{N}]+/gu, "_")}`;

const triggerDownload = (href: string, filename: string) => {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

export const downloadCertificateSvg = (cert: CertificateRow) => {
  const url = URL.createObjectURL(new Blob([certificateSvg(cert)], { type: "image/svg+xml" }));
  triggerDownload(url, `${fileBase(cert)}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Renders the certificate at 2x into a PNG (prints well on A4 landscape). */
export const downloadCertificatePng = (cert: CertificateRow) =>
  new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas not supported"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("Could not create image"));
        const url = URL.createObjectURL(blob);
        triggerDownload(url, `${fileBase(cert)}.png`);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      }, "image/png");
    };
    img.onerror = () => reject(new Error("Could not render certificate"));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(certificateSvg(cert))}`;
  });
