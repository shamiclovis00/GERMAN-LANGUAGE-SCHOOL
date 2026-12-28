import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarDays, X } from "lucide-react";
import { MODE_LABEL, formatIntakeDate, formatRwf, intakeFees, useOpenIntakes } from "@/lib/intakes";

const HIDDEN_ON = ["/admin", "/register", "/login", "/reset-password"];
const dismissKey = (id: string) => `gls-intake-banner-dismissed:${id}`;

/**
 * Floating "next intake" bar just below the fixed header, on public pages.
 * Shows the next OPEN intake set by the admin, with its start date and fees.
 * Dismissed per intake for the browser session; hidden when no intake is open.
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
  const close = () => {
    try {
      sessionStorage.setItem(dismissKey(next.id), "1");
    } catch {
      /* ignore */
    }
    setDismissed(next.id);
  };

  return (
    <div className="fixed top-[4.25rem] inset-x-0 z-40 px-3 pointer-events-none" role="region" aria-label="Next intake">
      <div className="pointer-events-auto mx-auto max-w-4xl rounded-2xl sm:rounded-full bg-secondary text-secondary-foreground shadow-elevated border border-secondary/40 pl-4 pr-2 py-2 flex items-center gap-2 sm:gap-3 text-sm">
        <CalendarDays className="w-4 h-4 shrink-0 hidden sm:block" aria-hidden="true" />
        <p className="flex-1 min-w-0 leading-snug">
          <span className="font-bold">{next.name}</span>
          <span> · starts {formatIntakeDate(next.starts_on)}</span>
          {next.ends_on && <span className="hidden xl:inline"> – {formatIntakeDate(next.ends_on)}</span>}
          {fees.length > 0 && (
            <span className="hidden md:inline"> · {fees.map(([m, f]) => `${MODE_LABEL[m]} ${formatRwf(f)}`).join(" · ")}</span>
          )}
          {next.registration_closes_on && <span className="hidden 2xl:inline"> · register by {formatIntakeDate(next.registration_closes_on)}</span>}
        </p>
        <Link
          to="/register"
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
