// Pure helpers for send-registration-email. No Deno or network access here,
// so they can be unit-tested with Vitest (src/test/registrationEmail.test.ts).

export const REQUIRED_SECRETS = [
  "RESEND_API_KEY",
  "RESEND_FROM",
  "REGISTRATION_EMAIL_TO",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

export type SecretName = (typeof REQUIRED_SECRETS)[number];

/** Names of required secrets that are missing or empty. */
export const missingSecrets = (get: (name: string) => string | undefined): SecretName[] =>
  REQUIRED_SECRETS.filter((name) => !get(name)?.trim());

export const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value);

export interface Registration {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  level: string;
  preferred_time: string;
  class_mode: string;
  created_at: string | null;
}

/** True when the registration was created more than 24 hours before `now` (or has no date). */
export const isTooOld = (createdAt: string | null, now: number): boolean => {
  if (!createdAt) return true;
  const t = Date.parse(createdAt);
  return Number.isNaN(t) || now - t > MAX_AGE_MS;
};

/** One key per registration and recipient, so a repeated call never sends twice. */
export const idempotencyKey = (registrationId: string, recipient: "school" | "student") =>
  `registration-${registrationId}-${recipient}`;

/** For logs: masks email addresses and phone-like numbers an error message may echo back. */
export const redact = (message: string) =>
  message
    .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, "[email]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[number]");

export const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Header-safe single line (no CR/LF), capped in length. */
export const oneLine = (value: unknown, max = 100) =>
  String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

const MODE_LABEL: Record<string, string> = { inperson: "In person", online: "Online", hybrid: "Hybrid" };
const mode = (m: string) => MODE_LABEL[m] ?? m;

const detailsTable = (r: Registration) => {
  const e = (v: unknown) => escapeHtml(v);
  return `
    <table border="1" cellpadding="6" style="border-collapse: collapse;">
      <tr><td><strong>Full name</strong></td><td>${e(r.full_name)}</td></tr>
      <tr><td><strong>Email</strong></td><td>${e(r.email)}</td></tr>
      <tr><td><strong>Phone</strong></td><td>${e(r.phone)}</td></tr>
      <tr><td><strong>Level</strong></td><td>${e(r.level)}</td></tr>
      <tr><td><strong>Preferred time</strong></td><td>${e(r.preferred_time)}</td></tr>
      <tr><td><strong>Class mode</strong></td><td>${e(mode(r.class_mode))}</td></tr>
    </table>`;
};

export interface EmailMessage {
  from: string;
  to: string;
  reply_to: string;
  subject: string;
  html: string;
}

/** Notification to the school. Reply-to is the student, so the school can answer directly. */
export const schoolEmail = (r: Registration, from: string, schoolTo: string): EmailMessage => ({
  from,
  to: schoolTo,
  reply_to: oneLine(r.email, 254),
  subject: `New registration: ${oneLine(r.full_name)}`,
  html: `
    <h2>New registration</h2>
    <p>A new student has registered for German Language School courses.</p>
    ${detailsTable(r)}
    <p>Contact the student on WhatsApp or by phone: <strong>${escapeHtml(r.phone)}</strong></p>`,
});

/** Confirmation to the student. Reply-to is the school's inbox. */
export const studentEmail = (r: Registration, from: string, schoolReplyTo: string): EmailMessage => ({
  from,
  to: oneLine(r.email, 254),
  reply_to: schoolReplyTo,
  subject: "We received your registration - German Language School",
  html: `
    <h2>Thank you, ${escapeHtml(r.full_name)}!</h2>
    <p>We received your registration for German Language School. These are the details you sent:</p>
    ${detailsTable(r)}
    <p>We will contact you on <strong>${escapeHtml(r.phone)}</strong> to confirm your enrollment.
    If anything is wrong, just reply to this email.</p>
    <p>German Language School, Kigali</p>`,
});

export type SendResult = { ok: true; id: string } | { ok: false; error: string };
export type Sender = (message: EmailMessage, idempotencyKey: string) => Promise<SendResult>;

/**
 * Sends the school notification and the student confirmation independently:
 * a failure (or a thrown error) in one never stops the other.
 */
export async function sendRegistrationEmails(send: Sender, r: Registration, from: string, school: string) {
  const attempt = (m: EmailMessage, key: string): Promise<SendResult> =>
    send(m, key).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
  const [schoolResult, studentResult] = await Promise.all([
    attempt(schoolEmail(r, from, school), idempotencyKey(r.id, "school")),
    attempt(studentEmail(r, from, school), idempotencyKey(r.id, "student")),
  ]);
  return { school: schoolResult, student: studentResult };
}
