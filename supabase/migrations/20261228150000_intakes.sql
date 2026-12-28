-- Intakes: the admin creates intakes (dates, levels, fees); the website shows open ones;
-- a registration can name its intake.
-- ADDITIVE: creates one table and two functions, and adds one OPTIONAL column to registrations.
-- Existing registrations keep intake_id = NULL. No existing row is changed or removed.
-- The registration insert rule is tightened only for the new column (it must be NULL or an open intake).
-- Safe to run more than once.
--
-- Who can do what (enforced by Row Level Security):
--   * Admin: create, edit, open and close intakes, set their fees; see private notes.
--   * Everyone else (visitors and students): only OPEN, upcoming intakes, through
--     public.open_intakes(), which returns the public fields only - never private notes.
--   * Nobody can DELETE an intake through the website (close it instead).

BEGIN;

CREATE TABLE IF NOT EXISTS public.intakes (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  starts_on              date NOT NULL,
  registration_closes_on date,
  levels                 text[] NOT NULL DEFAULT '{}'
                         CHECK (levels <@ ARRAY['A1','A2','B1','B2']::text[]),
  class_modes            text[] NOT NULL DEFAULT '{}'
                         CHECK (class_modes <@ ARRAY['inperson','online','hybrid']::text[]),
  status                 text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','closed')),
  -- Fees in Rwandan francs, set by the admin. NULL = not offered / not shown.
  fee_inperson           integer CHECK (fee_inperson IS NULL OR fee_inperson BETWEEN 0 AND 10000000),
  fee_online             integer CHECK (fee_online IS NULL OR fee_online BETWEEN 0 AND 10000000),
  fee_hybrid             integer CHECK (fee_hybrid IS NULL OR fee_hybrid BETWEEN 0 AND 10000000),
  public_note            text CHECK (public_note IS NULL OR length(public_note) <= 500),
  notes                  text CHECK (notes IS NULL OR length(notes) <= 2000),
  created_at             timestamptz NOT NULL DEFAULT now(),
  created_by             uuid,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT intakes_close_before_start
    CHECK (registration_closes_on IS NULL OR registration_closes_on <= starts_on)
);
-- (Re-runs: make sure the fee columns exist even if the table was created earlier.)
ALTER TABLE public.intakes ADD COLUMN IF NOT EXISTS fee_inperson integer CHECK (fee_inperson IS NULL OR fee_inperson BETWEEN 0 AND 10000000);
ALTER TABLE public.intakes ADD COLUMN IF NOT EXISTS fee_online integer CHECK (fee_online IS NULL OR fee_online BETWEEN 0 AND 10000000);
ALTER TABLE public.intakes ADD COLUMN IF NOT EXISTS fee_hybrid integer CHECK (fee_hybrid IS NULL OR fee_hybrid BETWEEN 0 AND 10000000);
CREATE INDEX IF NOT EXISTS intakes_status_start_idx ON public.intakes (status, starts_on);

CREATE OR REPLACE FUNCTION public.stamp_intake()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_intake ON public.intakes;
CREATE TRIGGER stamp_intake BEFORE INSERT OR UPDATE ON public.intakes
  FOR EACH ROW EXECUTE FUNCTION public.stamp_intake();

ALTER TABLE public.intakes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.intakes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.intakes TO authenticated;

DROP POLICY IF EXISTS "Admins can view intakes" ON public.intakes;
CREATE POLICY "Admins can view intakes" ON public.intakes
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can create intakes" ON public.intakes;
CREATE POLICY "Admins can create intakes" ON public.intakes
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can update intakes" ON public.intakes;
CREATE POLICY "Admins can update intakes" ON public.intakes
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Open, upcoming intakes for the public website: public fields only (never private notes).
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

-- Used by the registration rule: is this intake open for registration right now?
CREATE OR REPLACE FUNCTION public.intake_is_open(_intake uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.open_intakes() o WHERE o.id = _intake)
$$;
REVOKE ALL ON FUNCTION public.intake_is_open(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.intake_is_open(uuid) TO anon, authenticated;

-- Optional link from a registration to its intake. Existing rows stay NULL.
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS intake_id uuid REFERENCES public.intakes(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS registrations_intake_idx ON public.registrations (intake_id);

-- Same rule as before, plus: the intake (if given) must be open.
DROP POLICY IF EXISTS "Anyone can insert registration" ON public.registrations;
CREATE POLICY "Anyone can insert registration"
  ON public.registrations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (intake_id IS NULL OR public.intake_is_open(intake_id))
  );

COMMIT;
