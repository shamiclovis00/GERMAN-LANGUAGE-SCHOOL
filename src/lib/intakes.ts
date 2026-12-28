import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** An open, upcoming intake as the public website sees it (no private notes). */
export interface PublicIntake {
  id: string;
  name: string;
  starts_on: string;
  registration_closes_on: string | null;
  /** When the course ends (optional; missing before the end-date update). */
  ends_on?: string | null;
  levels: string[];
  class_modes: string[];
  fee_inperson: number | null;
  fee_online: number | null;
  fee_hybrid: number | null;
  public_note: string | null;
}

export const MODE_LABEL: Record<string, string> = { inperson: "In-person", online: "Online", hybrid: "Hybrid" };

/** Register page with this intake already chosen. */
export const intakeRegisterPath = (id: string, level?: string) =>
  `/register?intake=${encodeURIComponent(id)}${level ? `&level=${encodeURIComponent(level)}` : ""}`;

/** Does this intake offer the level? (No levels listed = all levels.) */
export const intakeOffersLevel = (i: PublicIntake, level: string) => i.levels.length === 0 || i.levels.includes(level);

/** 130000 -> "130,000 RWF" */
export const formatRwf = (n: number | null | undefined) => (n === null || n === undefined ? "" : `${n.toLocaleString("en-US")} RWF`);

/** "2027-01-12" -> "January 12, 2027" (date only, no time-zone shift). */
export const formatIntakeDate = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** Fees of an intake as [mode, amount] pairs, only for modes it offers (or all priced modes if none listed). */
export function intakeFees(i: PublicIntake): [string, number][] {
  const all: [string, number | null][] = [
    ["inperson", i.fee_inperson],
    ["online", i.fee_online],
    ["hybrid", i.fee_hybrid],
  ];
  return all.filter(([m, f]) => f != null && (i.class_modes.length === 0 || i.class_modes.includes(m))) as [string, number][];
}

// One request per page load, shared by every component that needs it.
let cache: Promise<PublicIntake[] | null> | null = null;

/** Open intakes, or null when the intakes feature isn't set up in the database yet. */
export function fetchOpenIntakes(): Promise<PublicIntake[] | null> {
  if (!cache) {
    const request = Promise.resolve(supabase.rpc("open_intakes")).then(
      ({ data, error }) => (error ? null : ((data as PublicIntake[]) ?? [])),
      () => null,
    );
    // Never keep prices hidden for long: after 6 s, fall back as if intakes weren't set up.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000));
    cache = Promise.race([request, timeout]);
  }
  return cache;
}

/** For tests and after an admin edits intakes. */
export function resetOpenIntakesCache() {
  cache = null;
}

/** { intakes: null } while loading or when the feature isn't set up; [] when none are open. */
export function useOpenIntakes() {
  const [intakes, setIntakes] = useState<PublicIntake[] | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchOpenIntakes().then((r) => {
      if (!alive) return;
      setIntakes(r);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  return { intakes, ready, next: intakes && intakes.length ? intakes[0] : null };
}
