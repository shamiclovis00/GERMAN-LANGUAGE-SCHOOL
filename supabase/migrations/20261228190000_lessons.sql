-- Lessons managed by the admin (replaces the fixed list in the website code).
--   * public.lessons: title, topic, level, YouTube video id, published/hidden, order.
--   * Visitors and students see PUBLISHED lessons only. Only the admin can add or
--     edit lessons. Nobody can delete a lesson through the website (hide it instead).
--   * A lesson cannot be published without a video.
--   * assessment_id links a lesson to its existing quiz; it never changes when a
--     lesson is renamed, so quizzes and past results stay connected.
--   * Seeds the 6 existing lessons with their quizzes: the 3 with correct videos
--     are published; the 3 that showed another lesson's video are HIDDEN with no
--     video until the admin adds the right link.
--   * Changes no existing record. Safe to run more than once.

BEGIN;

CREATE TABLE IF NOT EXISTS public.lessons (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  topic         text NOT NULL CHECK (length(btrim(topic)) BETWEEN 1 AND 60),
  level         text NOT NULL CHECK (level IN ('A1','A2','B1','B2','A1-A2','A2-B1','B1-B2')),
  youtube_id    text CHECK (youtube_id IS NULL OR youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  assessment_id text REFERENCES public.assessments(id) ON DELETE SET NULL,
  status        text NOT NULL DEFAULT 'hidden' CHECK (status IN ('published','hidden')),
  sort_order    integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1000000),
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lessons_published_needs_video CHECK (status = 'hidden' OR youtube_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS lessons_title_key ON public.lessons (lower(btrim(title)));
CREATE INDEX IF NOT EXISTS lessons_status_order_idx ON public.lessons (status, sort_order);

CREATE OR REPLACE FUNCTION public.stamp_lesson()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
    -- Lessons added from the website start without a quiz link.
    IF auth.uid() IS NOT NULL THEN
      NEW.assessment_id := NULL;
    END IF;
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
    NEW.assessment_id := OLD.assessment_id;  -- quiz link never changes
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_lesson ON public.lessons;
CREATE TRIGGER stamp_lesson BEFORE INSERT OR UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.stamp_lesson();

ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lessons FROM anon, authenticated;
GRANT SELECT ON public.lessons TO anon;
GRANT SELECT, INSERT, UPDATE ON public.lessons TO authenticated;

DROP POLICY IF EXISTS "Anyone can view published lessons" ON public.lessons;
CREATE POLICY "Anyone can view published lessons" ON public.lessons
  FOR SELECT TO anon, authenticated USING (status = 'published');
DROP POLICY IF EXISTS "Admins can view all lessons" ON public.lessons;
CREATE POLICY "Admins can view all lessons" ON public.lessons
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can create lessons" ON public.lessons;
CREATE POLICY "Admins can create lessons" ON public.lessons
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can update lessons" ON public.lessons;
CREATE POLICY "Admins can update lessons" ON public.lessons
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- The 6 existing lessons. U&'\2013' is the en dash used in the existing quiz names.
INSERT INTO public.lessons (title, topic, level, youtube_id, assessment_id, status, sort_order)
SELECT v.title, v.topic, v.level, v.youtube_id,
       CASE WHEN EXISTS (SELECT 1 FROM public.assessments a WHERE a.id = 'lesson:' || v.title)
            THEN 'lesson:' || v.title END,
       v.status, v.sort_order
FROM (VALUES
  (U&'German Alphabet \2013 Full Guide', 'Alphabet & Pronunciation', 'A1',    'VimJdZlhjyM', 'published', 10),
  ('Pronunciation Practice',            'Alphabet & Pronunciation', 'A1',    'xYuPIQMvEsg', 'published', 20),
  (U&'Numbers 1\2013100 in German',     'Numbers & Counting',       'A1',    'HDaH9GWowcE', 'published', 30),
  ('Articles: der, die, das',           'Basic Grammar',            'A1-A2', NULL,          'hidden',    40),
  ('Present Tense Verbs',               'Basic Grammar',            'A1-A2', NULL,          'hidden',    50),
  ('At the Restaurant',                 'Conversations',            'A2-B1', NULL,          'hidden',    60)
) AS v(title, topic, level, youtube_id, status, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.lessons l WHERE lower(btrim(l.title)) = lower(btrim(v.title)));

COMMIT;
