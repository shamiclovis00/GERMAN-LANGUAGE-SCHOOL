-- UNDO for 20261225130000_academic_levels_and_certificates.sql
-- Use only in an emergency: it brings back the old, weaker rules
-- (students could change their own level and create certificates).
-- It removes the new rules and functions but KEEPS every added column and its
-- data (requested_level, verification codes, statuses, audit fields), so it
-- can be re-applied later without losing anything.

DROP TRIGGER IF EXISTS stamp_registration_status ON public.registrations;
DROP FUNCTION IF EXISTS public.stamp_registration_status();

DROP FUNCTION IF EXISTS public.verify_certificate(text);
DROP FUNCTION IF EXISTS public.revoke_certificate(uuid);
DROP FUNCTION IF EXISTS public.issue_certificate(uuid, text);

DROP POLICY IF EXISTS "Admins can update certificates" ON public.certificates;
DROP POLICY IF EXISTS "Admins can insert certificates" ON public.certificates;
DROP POLICY IF EXISTS "Users can view own issued certificates" ON public.certificates;
CREATE POLICY "Users can view own certificates" ON public.certificates
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own certificates" ON public.certificates
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
-- Old inserts did not send these columns: relax them so the old site works.
ALTER TABLE public.certificates ALTER COLUMN verification_code DROP NOT NULL;
ALTER TABLE public.certificates ALTER COLUMN status DROP NOT NULL;

DROP TRIGGER IF EXISTS guard_profile_level ON public.profiles;
DROP FUNCTION IF EXISTS public.guard_profile_level();
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_level_check;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_requested_level_check;

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
CREATE POLICY "Admins can update profiles" ON public.profiles
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
