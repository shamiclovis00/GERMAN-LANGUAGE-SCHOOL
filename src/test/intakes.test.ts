import { describe, expect, it } from "vitest";
import { formatIntakeDate, formatRwf, intakeFees, type PublicIntake } from "@/lib/intakes";

const base: PublicIntake = {
  id: "i1",
  name: "January 2027",
  starts_on: "2027-01-12",
  registration_closes_on: null,
  levels: [],
  class_modes: [],
  fee_inperson: 130000,
  fee_online: 60000,
  fee_hybrid: null,
  public_note: null,
};

describe("intake formatting", () => {
  it("formats francs with thousands separators", () => {
    expect(formatRwf(130000)).toBe("130,000 RWF");
    expect(formatRwf(0)).toBe("0 RWF");
    expect(formatRwf(null)).toBe("");
  });
  it("formats the start date without shifting the day", () => {
    expect(formatIntakeDate("2027-01-12")).toBe("January 12, 2027");
    expect(formatIntakeDate("2026-12-31")).toBe("December 31, 2026");
  });
});

describe("intakeFees", () => {
  it("lists priced modes, skipping unpriced ones", () => {
    expect(intakeFees(base)).toEqual([["inperson", 130000], ["online", 60000]]);
  });
  it("only lists modes the intake offers", () => {
    expect(intakeFees({ ...base, class_modes: ["online"] })).toEqual([["online", 60000]]);
  });
  it("is empty when no fee is set", () => {
    expect(intakeFees({ ...base, fee_inperson: null, fee_online: null })).toEqual([]);
  });
});
