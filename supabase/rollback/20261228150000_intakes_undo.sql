-- UNDO for 20261228150000_intakes.sql
-- SAFETY: refuses if any intake exists or any registration is linked to one,
-- so no record can be lost by accident. Runs as one transaction: all or nothing.
-- Restores the registration insert rule exactly as it was before.

BEGIN;

DO $$
DECLARE n bigint := 0;
BEGIN
  IF to_regclass('public.intakes') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.intakes' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Undo refused: % intake record(s) exist', n; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'registrations' AND column_name = 'intake_id') THEN
    EXECUTE 'SELECT count(*) FROM public.registrations WHERE intake_id IS NOT NULL' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Undo refused: % registration(s) linked to an intake', n; END IF;
  END IF;
END $$;

DROP POLICY IF EXISTS "Anyone can insert registration" ON public.registrations;
CREATE POLICY "Anyone can insert registration"
  ON public.registrations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND (user_id IS NULL OR user_id = auth.uid())
  );

DROP INDEX IF EXISTS public.registrations_intake_idx;
ALTER TABLE public.registrations DROP COLUMN IF EXISTS intake_id;
DROP FUNCTION IF EXISTS public.intake_is_open(uuid);
DROP FUNCTION IF EXISTS public.open_intakes();
DROP TABLE IF EXISTS public.intakes;
DROP FUNCTION IF EXISTS public.stamp_intake();

COMMIT;
