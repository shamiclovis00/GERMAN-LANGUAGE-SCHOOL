-- UNDO for 20261228190000_lessons.sql
-- SAFETY: refuses if the admin has added or edited any lesson, so no work is lost.
-- Quizzes and quiz results are not touched (they live in other tables).

BEGIN;

DO $$
DECLARE n bigint := 0; changed bigint := 0;
BEGIN
  IF to_regclass('public.lessons') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.lessons' INTO n;
    EXECUTE 'SELECT count(*) FROM public.lessons WHERE updated_at <> created_at OR created_by IS NOT NULL' INTO changed;
    IF n > 6 OR changed > 0 THEN
      RAISE EXCEPTION 'Undo refused: lessons were added or edited by the admin. Nothing was changed.';
    END IF;
  END IF;
END $$;

DROP TABLE IF EXISTS public.lessons;
DROP FUNCTION IF EXISTS public.stamp_lesson();

COMMIT;
