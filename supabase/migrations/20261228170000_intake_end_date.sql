-- Intakes: add an end date (when the intake's course finishes).
--   * Adds intakes.ends_on (optional), which must be on or after the start date.
--   * open_intakes() also returns ends_on. Same rules as before: only open,
--     upcoming intakes, never private notes.
--   * Changes no existing row. Safe to run more than once.

BEGIN;

ALTER TABLE public.intakes ADD COLUMN IF NOT EXISTS ends_on date;

ALTER TABLE public.intakes DROP CONSTRAINT IF EXISTS intakes_end_after_start;
ALTER TABLE public.intakes ADD CONSTRAINT intakes_end_after_start
  CHECK (ends_on IS NULL OR ends_on >= starts_on);

DROP FUNCTION IF EXISTS public.open_intakes();
CREATE FUNCTION public.open_intakes()
RETURNS TABLE (id uuid, name text, starts_on date, registration_closes_on date,
               levels text[], class_modes text[], fee_inperson integer, fee_online integer,
               fee_hybrid integer, public_note text, ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.name, i.starts_on, i.registration_closes_on, i.levels, i.class_modes,
         i.fee_inperson, i.fee_online, i.fee_hybrid, i.public_note, i.ends_on
  FROM public.intakes i
  WHERE i.status = 'open'
    AND i.starts_on >= (now() AT TIME ZONE 'Africa/Kigali')::date
    AND (i.registration_closes_on IS NULL
         OR i.registration_closes_on >= (now() AT TIME ZONE 'Africa/Kigali')::date)
  ORDER BY i.starts_on, i.name
$$;
REVOKE ALL ON FUNCTION public.open_intakes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_intakes() TO anon, authenticated;

COMMIT;
