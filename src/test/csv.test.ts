import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csvCell", () => {
  it("leaves plain text alone", () => {
    expect(csvCell("Aline Uwase")).toBe("Aline Uwase");
    expect(csvCell(42)).toBe("42");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("Kabeza, Kigali")).toBe('"Kabeza, Kigali"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });

  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+250788000001")).toBe("'+250788000001");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });

  it("keeps German characters", () => {
    expect(csvCell("Ich möchte")).toBe("Ich möchte");
  });
});

describe("toCsv", () => {
  it("adds a BOM, header row and CRLF line endings", () => {
    const out = toCsv(["name", "level"], [["Aline", "A1"], ["Eric", "B1"]]);
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(out).toBe("\uFEFFname,level\r\nAline,A1\r\nEric,B1\r\n");
  });
});
