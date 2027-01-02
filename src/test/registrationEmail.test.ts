import { describe, expect, it } from "vitest";
import {
  idempotencyKey,
  isTooOld,
  isUuid,
  redact,
  sendRegistrationEmails,
  type Sender,
  missingSecrets,
  schoolEmail,
  studentEmail,
  type Registration,
} from "../../supabase/functions/send-registration-email/lib";

const reg: Registration = {
  id: "3f1c2a9e-8b7d-4c6e-9a5b-1d2e3f4a5b6c",
  full_name: "Ana <b>Uwase</b>\r\nBcc: x@evil.test",
  email: "ana@example.com",
  phone: "+250 788 000 000",
  level: "A1",
  preferred_time: "Morning",
  class_mode: "online",
  created_at: "2027-01-02T08:00:00Z",
};

describe("send-registration-email helpers", () => {
  it("reports missing or empty secrets by name only", () => {
    const env: Record<string, string> = { RESEND_API_KEY: "x", RESEND_FROM: "  ", SUPABASE_URL: "u" };
    expect(missingSecrets((n) => env[n])).toEqual(["RESEND_FROM", "REGISTRATION_EMAIL_TO", "SUPABASE_SERVICE_ROLE_KEY"]);
  });

  it("accepts only UUIDs as registration_id", () => {
    expect(isUuid(reg.id)).toBe(true);
    expect(isUuid("1; drop table")).toBe(false);
    expect(isUuid(42)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });

  it("refuses registrations older than 24 hours or without a date", () => {
    const now = Date.parse("2027-01-02T08:00:00Z");
    expect(isTooOld("2027-01-01T08:30:00Z", now)).toBe(false);
    expect(isTooOld("2027-01-01T07:59:00Z", now)).toBe(true);
    expect(isTooOld(null, now)).toBe(true);
    expect(isTooOld("not a date", now)).toBe(true);
  });

  it("uses one idempotency key per registration and recipient", () => {
    expect(idempotencyKey(reg.id, "school")).toBe(`registration-${reg.id}-school`);
    expect(idempotencyKey(reg.id, "student")).not.toBe(idempotencyKey(reg.id, "school"));
  });

  it("sends the student confirmation with reply-to set to the school", () => {
    const m = studentEmail(reg, "GLS <noreply@germanlanguageschool.site>", "germanlanguageschoolkm@gmail.com");
    expect(m.to).toBe("ana@example.com");
    expect(m.reply_to).toBe("germanlanguageschoolkm@gmail.com");
    expect(m.html).not.toContain("<b>Uwase</b>");
    expect(m.html).toContain("&lt;b&gt;Uwase&lt;/b&gt;");
  });

  it("notifies the school with a single-line subject and escaped details", () => {
    const m = schoolEmail(reg, "GLS <noreply@germanlanguageschool.site>", "germanlanguageschoolkm@gmail.com");
    expect(m.to).toBe("germanlanguageschoolkm@gmail.com");
    expect(m.reply_to).toBe("ana@example.com");
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).toContain("Online");
    expect(m.html).not.toContain("<b>");
  });
});

describe("sending both emails", () => {
  const from = "GLS <noreply@germanlanguageschool.site>";
  const school = "germanlanguageschoolkm@gmail.com";

  it("still sends the student email when the school email fails, and vice versa", async () => {
    for (const failing of ["school", "student"]) {
      const keys: string[] = [];
      const send: Sender = async (_m, key) => {
        keys.push(key);
        if (key.endsWith(failing)) return { ok: false, error: "422 validation_error" };
        return { ok: true, id: "re_1" };
      };
      const r = await sendRegistrationEmails(send, reg, from, school);
      expect(keys.sort()).toEqual([idempotencyKey(reg.id, "school"), idempotencyKey(reg.id, "student")].sort());
      expect(r[failing as "school" | "student"].ok).toBe(false);
      expect(r[failing === "school" ? "student" : "school"].ok).toBe(true);
    }
  });

  it("treats a thrown error as a failure without stopping the other email", async () => {
    const send: Sender = async (_m, key) => {
      if (key.endsWith("school")) throw new Error("network down");
      return { ok: true, id: "re_2" };
    };
    const r = await sendRegistrationEmails(send, reg, from, school);
    expect(r.school).toEqual({ ok: false, error: "network down" });
    expect(r.student.ok).toBe(true);
  });

  it("masks email addresses and phone numbers in logged errors", () => {
    const msg = redact("422 Invalid `to` field: ana@example.com (phone +250 788 000 000)");
    expect(msg).not.toContain("ana@example.com");
    expect(msg).not.toContain("788");
    expect(msg).toContain("422");
  });
});
