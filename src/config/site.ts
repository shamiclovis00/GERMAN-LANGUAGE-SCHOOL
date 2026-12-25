// Central place for school details that change over time.
// Update NEXT_INTAKE when a new intake is announced (format: YYYY-MM-DD).
export const NEXT_INTAKE: string | null = null;

export const WHATSAPP_NUMBER = "250798378927";

/**
 * Returns the intake date formatted for display (e.g. "April 13, 2026"),
 * or null when no date is set or the date has already passed.
 */
export const upcomingIntake = (): string | null => {
  if (!NEXT_INTAKE) return null;
  const date = new Date(`${NEXT_INTAKE}T23:59:59`);
  if (Number.isNaN(date.getTime()) || date < new Date()) return null;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
};

/** Official public address. Certificate verification links always point here. */
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, "") || "https://germanlangschool.vercel.app";

/** Shown wherever certificates appear. */
export const CERTIFICATE_DISCLAIMER =
  "Internal school certificate of course completion. It is not a Goethe-Institut, ÖSD or telc examination certificate.";
