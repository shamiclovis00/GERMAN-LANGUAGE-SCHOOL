-- Undo 20261228170000_intake_end_date. Refuses if any intake has an end date set.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.intakes WHERE ends_on IS NOT NULL) THEN
    RAISE EXCEPTION 'Some intakes have an end date. Nothing was changed.';
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.open_intakes();
CREATE FUNCTION public.open_intakes()
RETURNS TABLE (id uuid, name text, starts_on date, registration_closes_on date,
               levels text[], class_modes text[], fee_inperson integer, fee_online integer,
               fee_hybrid integer, public_note text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.name, i.starts_on, i.registration_closes_on, i.levels, i.class_modes,
         i.fee_inperson, i.fee_online, i.fee_hybrid, i.public_note
  FROM public.intakes i
  WHERE i.status = 'open'
    AND i.starts_on >= (now() AT TIME ZONE 'Africa/Kigali')::date
    AND (i.registration_closes_on IS NULL
         OR i.registration_closes_on >= (now() AT TIME ZONE 'Africa/Kigali')::date)
  ORDER BY i.starts_on, i.name
$$;
REVOKE ALL ON FUNCTION public.open_intakes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.open_intakes() TO anon, authenticated;

ALTER TABLE public.intakes DROP CONSTRAINT IF EXISTS intakes_end_after_start;
ALTER TABLE public.intakes DROP COLUMN IF EXISTS ends_on;

COMMIT;
