-- UNDO for 20261228120000_classes_and_attendance.sql
-- Removes the classes, enrolments and attendance tables.
-- SAFETY: refuses to run if any class, enrolment or attendance record exists,
-- so real records can never be lost by accident. Export them first (Admin -> Reports)
-- and ask before removing data by hand.
-- Nothing outside these three tables is touched. Runs as one transaction: all or nothing.

BEGIN;

DO $$
DECLARE n bigint := 0;
BEGIN
  IF to_regclass('public.attendance') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.attendance' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Undo refused: % attendance record(s) exist', n; END IF;
  END IF;
  IF to_regclass('public.class_enrollments') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.class_enrollments' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Undo refused: % enrolment record(s) exist', n; END IF;
  END IF;
  IF to_regclass('public.classes') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.classes' INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Undo refused: % class record(s) exist', n; END IF;
  END IF;
END $$;

DROP POLICY IF EXISTS "Students can view their classes" ON public.classes;
DROP FUNCTION IF EXISTS public.my_classes();
DROP TABLE IF EXISTS public.attendance;
DROP TABLE IF EXISTS public.class_enrollments;
DROP TABLE IF EXISTS public.classes;
DROP FUNCTION IF EXISTS public.stamp_attendance();
DROP FUNCTION IF EXISTS public.stamp_class_enrollment();
DROP FUNCTION IF EXISTS public.stamp_class();

COMMIT;
