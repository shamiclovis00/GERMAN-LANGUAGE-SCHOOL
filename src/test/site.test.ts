import { describe, it, expect } from "vitest";
import { SITE_URL } from "@/config/site";
import { verifyUrl, certificateSvg } from "@/lib/certificate";

describe("certificates", () => {
  it("verification links always point at the official site", () => {
    expect(SITE_URL).toBe("https://germanlangschool.vercel.app");
    expect(verifyUrl("GLS-2026-ABC")).toBe("https://germanlangschool.vercel.app/verify?code=GLS-2026-ABC");
  });

  it("states it is an internal certificate and escapes names", () => {
    const svg = certificateSvg({ full_name: "<b>Ana & Co</b>", level: "A1", issued_at: "2026-12-25T00:00:00Z", verification_code: "GLS-2026-ABC" } as never);
    expect(svg).toContain("Not a Goethe-Institut, ÖSD or telc examination certificate");
    expect(svg).toContain("&lt;b&gt;Ana &amp; Co&lt;/b&gt;");
    expect(svg).not.toContain("<b>Ana");
    expect(svg).not.toContain("M&amp;K");
  });
});
