import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, X } from "lucide-react";
import { MODE_LABEL, formatIntakeDate, formatRwf, intakeFees, intakeRegisterPath, useOpenIntakes } from "@/lib/intakes";

const HIDDEN_ON = ["/admin", "/register", "/login", "/reset-password"];
const dismissKey = (id: string) => `gls-intake-banner-dismissed:${id}`;

/**
 * Floating "next intake" bar just below the fixed header, on public pages.
 * The intake's details run across it like a ticker; clicking goes to the
 * Register page with that intake chosen. Dismissed per intake for the session.
 */
export default function IntakeBanner() {
  const { next } = useOpenIntakes();
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState<string | null>(() => null);

  if (!next || HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;
  let isDismissed = dismissed === next.id;
  try {
    isDismissed = isDismissed || sessionStorage.getItem(dismissKey(next.id)) === "1";
  } catch {
    /* storage unavailable: just don't remember */
  }
  if (isDismissed) return null;

  const fees = intakeFees(next);
  const to = intakeRegisterPath(next.id);
  const parts = [
    "Now accepting registrations",
    `${next.name}: ${formatIntakeDate(next.starts_on)}${next.ends_on ? ` – ${formatIntakeDate(next.ends_on)}` : ""}`,
    ...fees.map(([m, f]) => `${MODE_LABEL[m]} ${formatRwf(f)}`),
    ...(next.registration_closes_on ? [`Register by ${formatIntakeDate(next.registration_closes_on)}`] : []),
  ];
  const summary = parts.join(" · ");
  const close = () => {
    try {
      sessionStorage.setItem(dismissKey(next.id), "1");
    } catch {
      /* ignore */
    }
    setDismissed(next.id);
  };
  const run = (copy: boolean) => (
    <span className={`flex shrink-0 items-center gap-6 pr-6 ${copy ? "gls-ticker-copy" : ""}`} aria-hidden={copy || undefined}>
      {parts.map((p, k) => (
        <span key={k} className={k === 1 ? "font-bold" : ""}>
          {p}
          <span className="ml-6 opacity-60" aria-hidden="true">★</span>
        </span>
      ))}
    </span>
  );

  return (
    <div className="fixed top-[4.25rem] inset-x-0 z-40 px-3 pointer-events-none" role="region" aria-label="Next intake">
      <div className="pointer-events-auto mx-auto max-w-4xl rounded-full bg-secondary text-secondary-foreground shadow-elevated border border-secondary/40 pl-3 sm:pl-4 pr-2 py-1.5 flex items-center gap-2 sm:gap-3 text-sm">
        <span className="relative hidden sm:flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
        </span>
        <CalendarDays className="w-4 h-4 shrink-0 sm:hidden" aria-hidden="true" />
        {/* Mouse/touch shortcut; keyboard and screen-reader users get the Register link below. */}
        <Link to={to} tabIndex={-1} aria-hidden="true" className="gls-ticker-wrap flex-1 min-w-0 overflow-hidden whitespace-nowrap py-0.5">
          <span className="gls-ticker inline-flex w-max">
            {run(false)}
            {run(true)}
          </span>
        </Link>
        <span className="sr-only">{summary}</span>
        <Link
          to={to}
          aria-label={`Register for ${next.name}`}
          className="shrink-0 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs sm:text-sm font-semibold hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground"
        >
          Register
        </Link>
        <button
          type="button"
          onClick={close}
          className="shrink-0 rounded-full p-1.5 hover:bg-black/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Hide intake announcement"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
