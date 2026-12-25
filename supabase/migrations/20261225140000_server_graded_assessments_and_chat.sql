-- Server-graded assessments and admin live chat.
-- Approved by the project owner on 2026-12-25, subject to a production backup and schema review.
-- Requires 20261225120000 and 20261225130000. Undo script: supabase/rollback/.
-- No rows are deleted. RLS stays enabled on every table.
--
-- Before: every question AND its correct answer shipped in the website's
-- JavaScript, the browser computed the score, and students inserted any score
-- they liked into quiz_results. After: questions live here, answers never leave
-- the database until an attempt is submitted, and only these functions write
-- quiz_results.

-- ═════════════════════════════════ Question bank ═══════════════════════════
CREATE TABLE IF NOT EXISTS public.assessments (
  id         text PRIMARY KEY,                -- e.g. 'lesson:<title>', 'assignment:A1:0', 'placement'
  kind       text NOT NULL CHECK (kind IN ('lesson','assignment','placement')),
  level      text,                            -- A1..B2 for assignments; a label such as 'A1–A2' for lessons
  slot       integer,                         -- assignment rotation order within a level
  title      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assessment_questions (
  assessment_id text NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  position      integer NOT NULL CHECK (position >= 0),
  prompt        text NOT NULL,
  options       jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 8),
  correct_index integer NOT NULL,
  level         text,
  PRIMARY KEY (assessment_id, position),
  CHECK (correct_index >= 0 AND correct_index < jsonb_array_length(options))
);

ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;

-- Only admins may read the bank directly (it contains the answers).
-- Students and visitors use get_assessment(), which never returns answers.
DROP POLICY IF EXISTS "Admins can view assessments" ON public.assessments;
CREATE POLICY "Admins can view assessments" ON public.assessments
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can view assessment questions" ON public.assessment_questions;
CREATE POLICY "Admins can view assessment questions" ON public.assessment_questions
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ════════════════════════════════ Quiz results ═════════════════════════════
ALTER TABLE public.quiz_results ADD COLUMN IF NOT EXISTS assessment_id text;
ALTER TABLE public.quiz_results ADD COLUMN IF NOT EXISTS answers jsonb;
-- Existing rows were scored in the browser: kept, but marked as not trusted.
ALTER TABLE public.quiz_results ADD COLUMN IF NOT EXISTS graded_on_server boolean NOT NULL DEFAULT false;

-- Students can no longer write their own scores.
DROP POLICY IF EXISTS "Users can insert own quiz results" ON public.quiz_results;

-- One official attempt per weekly assignment (week key = lesson_id).
CREATE UNIQUE INDEX IF NOT EXISTS quiz_results_one_server_attempt_per_week
  ON public.quiz_results (user_id, lesson_id)
  WHERE graded_on_server AND assessment_id LIKE 'assignment:%';

-- ═══════════════════════════════════ Functions ═════════════════════════════
CREATE OR REPLACE FUNCTION public.assessment_week_number()
RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT floor(extract(epoch FROM now()) / 604800)::bigint $$;  -- same week count the site always used

-- The assignment this week for a level: rotates through that level's assignments.
CREATE OR REPLACE FUNCTION public.current_assignment_id(_level text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bank AS (
    SELECT id, row_number() OVER (ORDER BY slot, id) - 1 AS idx, count(*) OVER () AS n
    FROM public.assessments WHERE kind = 'assignment' AND level = _level
  )
  SELECT id FROM bank WHERE idx = public.assessment_week_number() % n
$$;

-- Questions WITHOUT answers. Lessons and the placement test are public (guests
-- can practise); weekly assignments are only served via get_weekly_assignment().
CREATE OR REPLACE FUNCTION public.get_assessment(_assessment text)
RETURNS TABLE (q_position integer, prompt text, options jsonb, level text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT q.position, q.prompt, q.options, q.level
  FROM public.assessment_questions q
  JOIN public.assessments a ON a.id = q.assessment_id
  WHERE a.id = _assessment AND a.kind IN ('lesson','placement')
  ORDER BY q.position
$$;

-- This week's assignment for the signed-in student's OFFICIAL level.
CREATE OR REPLACE FUNCTION public.get_weekly_assignment()
RETURNS TABLE (assessment_id text, title text, level text, week_key text,
               expires_at timestamptz, already_done boolean, questions jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  lvl text;
  aid text;
  wk bigint := public.assessment_week_number();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to see your assignment' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(p.level, 'A1') INTO lvl FROM public.profiles p WHERE p.id = uid;
  lvl := coalesce(lvl, 'A1');
  aid := public.current_assignment_id(lvl);
  IF aid IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT a.id, a.title, lvl, lvl || '-week-' || wk,
         to_timestamp((wk + 1) * 604800),
         EXISTS (SELECT 1 FROM public.quiz_results r WHERE r.user_id = uid AND r.lesson_id = lvl || '-week-' || wk),
         (SELECT jsonb_agg(jsonb_build_object('position', q.position, 'prompt', q.prompt, 'options', q.options) ORDER BY q.position)
            FROM public.assessment_questions q WHERE q.assessment_id = a.id)
  FROM public.assessments a WHERE a.id = aid;
END;
$$;

-- Grade an attempt on the server. Answers are option indexes in question
-- order (NULL = unanswered). Signed-in attempts are recorded; guests on lessons
-- and the placement test get their result without anything being saved.
CREATE OR REPLACE FUNCTION public.submit_assessment(_assessment text, _answers integer[])
RETURNS TABLE (score integer, total integer, correct integer[], recommended_level text, qualifies_for text)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  a public.assessments;
  lvl text;
  label text;
  n integer;
  s integer;
  key integer[];
  rec text := NULL;
  nxt text := NULL;
  levels text[] := ARRAY['A1','A2','B1','B2'];
BEGIN
  SELECT * INTO a FROM public.assessments WHERE id = _assessment;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown assessment' USING ERRCODE = '22023';
  END IF;

  SELECT array_agg(q.correct_index ORDER BY q.position), count(*)
    INTO key, n
    FROM public.assessment_questions q WHERE q.assessment_id = a.id;
  IF coalesce(array_length(_answers, 1), 0) <> n THEN
    RAISE EXCEPTION 'Expected % answers', n USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO s
    FROM generate_subscripts(key, 1) i WHERE _answers[i] IS NOT DISTINCT FROM key[i];

  IF a.kind = 'assignment' THEN
    IF uid IS NULL THEN
      RAISE EXCEPTION 'Sign in to submit assignments' USING ERRCODE = '42501';
    END IF;
    SELECT coalesce(p.level, 'A1') INTO lvl FROM public.profiles p WHERE p.id = uid;
    lvl := coalesce(lvl, 'A1');
    IF a.id IS DISTINCT FROM public.current_assignment_id(lvl) THEN
      RAISE EXCEPTION 'This is not your assignment for this week' USING ERRCODE = '42501';
    END IF;
    label := lvl || '-week-' || public.assessment_week_number();
    IF EXISTS (SELECT 1 FROM public.quiz_results r WHERE r.user_id = uid AND r.lesson_id = label) THEN
      RAISE EXCEPTION 'You have already completed this week''s assignment' USING ERRCODE = '23505';
    END IF;
    IF s * 100 >= n * 80 AND array_position(levels, lvl) < 4 THEN
      nxt := levels[array_position(levels, lvl) + 1];   -- informational: a teacher decides
    END IF;
  ELSIF a.kind = 'placement' THEN
    label := 'Placement Test';
    rec := CASE WHEN s * 4 <= n THEN 'A1' WHEN s * 2 <= n THEN 'A2' WHEN s * 4 <= n * 3 THEN 'B1' ELSE 'B2' END;
  ELSE
    label := a.title;
  END IF;

  IF uid IS NOT NULL THEN
    INSERT INTO public.quiz_results (user_id, lesson_id, score, total, assessment_id, answers, graded_on_server)
    VALUES (uid, label, s, n, a.id, to_jsonb(_answers), true);
  END IF;

  RETURN QUERY SELECT s, n, key, rec, nxt;
END;
$$;

REVOKE ALL ON FUNCTION public.get_weekly_assignment() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_weekly_assignment() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_assessment(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_assessment(text, integer[]) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.current_assignment_id(text) FROM PUBLIC, anon, authenticated;

-- ═══════════════════════════════════ Live chat ═════════════════════════════
-- Who actually sent each message, set by the database (cannot be faked).
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS sender_id uuid;
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS read_by_admin_at timestamptz;

CREATE OR REPLACE FUNCTION public.stamp_chat_message()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.sender_id := auth.uid();
  NEW.created_at := now();
  IF NOT NEW.is_admin THEN
    NEW.read_by_admin_at := NULL;
  ELSE
    NEW.read_by_admin_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_chat_message ON public.chat_messages;
CREATE TRIGGER stamp_chat_message
  BEFORE INSERT ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.stamp_chat_message();

-- Admins mark a conversation as read (students have no UPDATE rights at all).
CREATE OR REPLACE FUNCTION public.mark_conversation_read(_student uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can do this' USING ERRCODE = '42501';
  END IF;
  UPDATE public.chat_messages SET read_by_admin_at = now()
   WHERE user_id = _student AND NOT is_admin AND read_by_admin_at IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_conversation_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(uuid) TO authenticated;

-- ═════════════════════════════════ Question data ═══════════════════════════
-- Generated from supabase/seed/assessments.json by scripts/build-assessment-seed.cjs.
-- Re-running updates the questions in place.

INSERT INTO public.assessments (id, kind, level, slot, title) VALUES
  ('lesson:German Alphabet – Full Guide', 'lesson', 'A1', NULL, 'German Alphabet – Full Guide'),
  ('lesson:Pronunciation Practice', 'lesson', 'A1', NULL, 'Pronunciation Practice'),
  ('lesson:Numbers 1–100 in German', 'lesson', 'A1', NULL, 'Numbers 1–100 in German'),
  ('lesson:Articles: der, die, das', 'lesson', 'A1–A2', NULL, 'Articles: der, die, das'),
  ('lesson:Present Tense Verbs', 'lesson', 'A1–A2', NULL, 'Present Tense Verbs'),
  ('lesson:At the Restaurant', 'lesson', 'A2–B1', NULL, 'At the Restaurant'),
  ('assignment:A1:0', 'assignment', 'A1', 0, 'Week: Greetings & Introductions'),
  ('assignment:A1:1', 'assignment', 'A1', 1, 'Week: Colors & Objects'),
  ('assignment:A2:0', 'assignment', 'A2', 0, 'Week: Daily Routines'),
  ('assignment:B1:0', 'assignment', 'B1', 0, 'Week: Expressing Opinions'),
  ('assignment:B2:0', 'assignment', 'B2', 0, 'Week: Advanced Grammar'),
  ('placement', 'placement', NULL, NULL, 'Placement Test')
ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, level = EXCLUDED.level, slot = EXCLUDED.slot, title = EXCLUDED.title;

INSERT INTO public.assessment_questions (assessment_id, position, prompt, options, correct_index, level) VALUES
  ('lesson:German Alphabet – Full Guide', 0, 'How many letters are in the German alphabet?', '["26","30","28","24"]'::jsonb, 1, 'A1'),
  ('lesson:German Alphabet – Full Guide', 1, 'What is the special German letter ''ß'' called?', '["Eszett","Umlaut","Doppel-S","Beta"]'::jsonb, 0, 'A1'),
  ('lesson:German Alphabet – Full Guide', 2, 'Which letters have Umlaut versions in German?', '["A, O, U","E, I, O","A, E, I","O, U, I"]'::jsonb, 0, 'A1'),
  ('lesson:German Alphabet – Full Guide', 3, 'How is the German letter ''V'' typically pronounced?', '["Like English V","Like English F","Like English W","Like English B"]'::jsonb, 1, 'A1'),
  ('lesson:German Alphabet – Full Guide', 4, 'What sound does ''Z'' make in German?', '["Like English Z","Like ''ts''","Like ''sh''","Like ''th''"]'::jsonb, 1, 'A1'),
  ('lesson:Pronunciation Practice', 0, 'How is ''ch'' pronounced in ''ich''?', '["Like ''k''","Like ''sh''","A soft hissing sound","Like ''ch'' in ''church''"]'::jsonb, 2, 'A1'),
  ('lesson:Pronunciation Practice', 1, 'The German ''W'' sounds like which English letter?', '["W","V","F","U"]'::jsonb, 1, 'A1'),
  ('lesson:Pronunciation Practice', 2, 'How is ''ei'' pronounced in German?', '["Like ''ee''","Like ''eye''","Like ''ay''","Like ''oy''"]'::jsonb, 1, 'A1'),
  ('lesson:Pronunciation Practice', 3, 'What sound does ''eu'' make in German?', '["Like ''ew''","Like ''oy''","Like ''oo''","Like ''ay''"]'::jsonb, 1, 'A1'),
  ('lesson:Pronunciation Practice', 4, 'How is ''sch'' pronounced?', '["Like ''sk''","Like ''sh''","Like ''ch''","Like ''sch''"]'::jsonb, 1, 'A1'),
  ('lesson:Numbers 1–100 in German', 0, 'What is ''dreizehn'' in English?', '["30","3","13","33"]'::jsonb, 2, 'A1'),
  ('lesson:Numbers 1–100 in German', 1, 'How do you say 25 in German?', '["Zweifünf","Fünfundzwanzig","Zwanzigfünf","Fünfzwanzig"]'::jsonb, 1, 'A1'),
  ('lesson:Numbers 1–100 in German', 2, 'What is ''siebzig'' in English?', '["17","7","70","77"]'::jsonb, 2, 'A1'),
  ('lesson:Numbers 1–100 in German', 3, 'How do you say 100 in German?', '["Hundert","Tausend","Zehnzehn","Hunder"]'::jsonb, 0, 'A1'),
  ('lesson:Numbers 1–100 in German', 4, 'What is ''achtundvierzig'' in English?', '["84","48","44","88"]'::jsonb, 1, 'A1'),
  ('lesson:Articles: der, die, das', 0, 'Which article is used for masculine nouns?', '["die","das","der","den"]'::jsonb, 2, 'A1–A2'),
  ('lesson:Articles: der, die, das', 1, '''Die Frau'' means:', '["The man","The child","The woman","The house"]'::jsonb, 2, 'A1–A2'),
  ('lesson:Articles: der, die, das', 2, 'Which article is used for neuter nouns?', '["der","die","das","dem"]'::jsonb, 2, 'A1–A2'),
  ('lesson:Articles: der, die, das', 3, 'What is the plural article in German?', '["der","die","das","den"]'::jsonb, 1, 'A1–A2'),
  ('lesson:Articles: der, die, das', 4, '''Das Kind'' means:', '["The man","The child","The woman","The dog"]'::jsonb, 1, 'A1–A2'),
  ('lesson:Present Tense Verbs', 0, 'What is the correct form: ''Ich ___ Deutsch'' (lernen)?', '["lernt","lerne","lernen","lernst"]'::jsonb, 1, 'A1–A2'),
  ('lesson:Present Tense Verbs', 1, '''Er spricht Deutsch'' means:', '["He writes German","He speaks German","He reads German","He learns German"]'::jsonb, 1, 'A1–A2'),
  ('lesson:Present Tense Verbs', 2, 'Complete: ''Du ___ Kaffee'' (trinken)', '["trinkt","trinke","trinkst","trinken"]'::jsonb, 2, 'A1–A2'),
  ('lesson:Present Tense Verbs', 3, 'What is ''wir gehen'' in English?', '["We go","We come","We stay","We run"]'::jsonb, 0, 'A1–A2'),
  ('lesson:Present Tense Verbs', 4, 'Complete: ''Sie (she) ___ ein Buch'' (lesen)', '["lest","lese","liest","lesen"]'::jsonb, 2, 'A1–A2'),
  ('lesson:At the Restaurant', 0, 'How do you say ''I would like...'' in German?', '["Ich möchte...","Ich will...","Ich brauche...","Ich habe..."]'::jsonb, 0, 'A2–B1'),
  ('lesson:At the Restaurant', 1, '''Die Rechnung, bitte'' means:', '["The menu, please","The bill, please","The food, please","The drink, please"]'::jsonb, 1, 'A2–B1'),
  ('lesson:At the Restaurant', 2, 'How do you say ''Enjoy your meal!'' in German?', '["Guten Appetit!","Prost!","Danke schön!","Bitte schön!"]'::jsonb, 0, 'A2–B1'),
  ('lesson:At the Restaurant', 3, 'What does ''Herr Ober'' mean?', '["Mr. Chef","Waiter","Manager","Friend"]'::jsonb, 1, 'A2–B1'),
  ('lesson:At the Restaurant', 4, '''Ich hätte gern ein Wasser'' means:', '["I have water","I need water","I would like a water","I drink water"]'::jsonb, 2, 'A2–B1'),
  ('assignment:A1:0', 0, 'How do you say ''Hello'' formally?', '["Hallo","Guten Tag","Tschüss","Morgen"]'::jsonb, 1, 'A1'),
  ('assignment:A1:0', 1, '''Wie heißt du?'' asks for your:', '["Age","Name","Job","Address"]'::jsonb, 1, 'A1'),
  ('assignment:A1:0', 2, 'What does ''Danke'' mean?', '["Sorry","Please","Thank you","Goodbye"]'::jsonb, 2, 'A1'),
  ('assignment:A1:0', 3, '''Woher kommst du?'' means:', '["How old are you?","Where are you from?","What do you do?","Where do you live?"]'::jsonb, 1, 'A1'),
  ('assignment:A1:0', 4, 'Which is a farewell?', '["Guten Morgen","Bitte","Auf Wiedersehen","Entschuldigung"]'::jsonb, 2, 'A1'),
  ('assignment:A1:1', 0, '''Rot'' means:', '["Blue","Green","Red","Yellow"]'::jsonb, 2, 'A1'),
  ('assignment:A1:1', 1, 'What color is ''Schwarz''?', '["White","Black","Gray","Brown"]'::jsonb, 1, 'A1'),
  ('assignment:A1:1', 2, '''Der Tisch'' means:', '["The chair","The table","The door","The wall"]'::jsonb, 1, 'A1'),
  ('assignment:A1:1', 3, 'What is ''das Fenster''?', '["The floor","The ceiling","The window","The lamp"]'::jsonb, 2, 'A1'),
  ('assignment:A1:1', 4, '''Blau'' is:', '["Blue","Brown","Pink","Orange"]'::jsonb, 0, 'A1'),
  ('assignment:A2:0', 0, '''Ich stehe um 7 Uhr auf'' means:', '["I eat at 7","I sleep at 7","I wake up at 7","I leave at 7"]'::jsonb, 2, 'A2'),
  ('assignment:A2:0', 1, 'What does ''frühstücken'' mean?', '["To have dinner","To have breakfast","To cook","To shop"]'::jsonb, 1, 'A2'),
  ('assignment:A2:0', 2, '''Ich dusche mich'' — ''sich duschen'' is:', '["Reflexive verb","Modal verb","Irregular verb","Passive verb"]'::jsonb, 0, 'A2'),
  ('assignment:A2:0', 3, '''Abends'' means:', '["In the morning","At noon","In the evening","At night"]'::jsonb, 2, 'A2'),
  ('assignment:A2:0', 4, 'Complete: ''Ich ___ jeden Tag zur Arbeit.'' (fahren)', '["fährt","fahre","fahren","fuhr"]'::jsonb, 1, 'A2'),
  ('assignment:B1:0', 0, '''Meiner Meinung nach'' means:', '["In my opinion","According to studies","Generally speaking","Without doubt"]'::jsonb, 0, 'B1'),
  ('assignment:B1:0', 1, 'Which conjunction means ''because''?', '["obwohl","weil","aber","oder"]'::jsonb, 1, 'B1'),
  ('assignment:B1:0', 2, '''Ich finde, dass...'' requires:', '["Verb second position","Verb at end","No verb","Two verbs"]'::jsonb, 1, 'B1'),
  ('assignment:B1:0', 3, '''Einerseits... andererseits'' means:', '["First... then","On one hand... on the other","Both... and","Neither... nor"]'::jsonb, 1, 'B1'),
  ('assignment:B1:0', 4, '''Es kommt darauf an'' means:', '["It''s coming","It depends","It''s expensive","It''s important"]'::jsonb, 1, 'B1'),
  ('assignment:B2:0', 0, 'Konjunktiv II of ''sein'':', '["wäre","würde sein","sei","ist"]'::jsonb, 0, 'B2'),
  ('assignment:B2:0', 1, '''Nachdem er gegessen hatte, ___ er.''', '["geht","ging","gehen","gegangen"]'::jsonb, 1, 'B2'),
  ('assignment:B2:0', 2, 'Passive voice: ''Das Buch wird ___.''', '["lesen","gelesen","las","liest"]'::jsonb, 1, 'B2'),
  ('assignment:B2:0', 3, '''Je... desto'' structure requires:', '["Comparative forms","Superlative forms","Infinitive","Past participle"]'::jsonb, 0, 'B2'),
  ('assignment:B2:0', 4, '''Lassen + Infinitiv'' expresses:', '["Permission or causation","Obligation","Possibility","Hope"]'::jsonb, 0, 'B2'),
  ('placement', 0, 'How do you say ''Good morning'' in German?', '["Guten Abend","Guten Morgen","Gute Nacht","Guten Tag"]'::jsonb, 1, 'A1'),
  ('placement', 1, 'What does ''Ich heiße Anna'' mean?', '["I am from Anna","I like Anna","My name is Anna","I see Anna"]'::jsonb, 2, 'A1'),
  ('placement', 2, 'Which is the correct article for ''Buch'' (book)?', '["der","die","das","den"]'::jsonb, 2, 'A1'),
  ('placement', 3, 'How do you say the number 7 in German?', '["sechs","sieben","acht","neun"]'::jsonb, 1, 'A1'),
  ('placement', 4, 'Complete: ''Ich ___ aus Ruanda.'' (I am from Rwanda)', '["bist","bin","ist","sind"]'::jsonb, 1, 'A1'),
  ('placement', 5, 'What is the past tense of ''gehen'' (to go)?', '["gegangt","gegangen","gegeht","gehte"]'::jsonb, 1, 'A2'),
  ('placement', 6, '''Ich möchte einen Kaffee bestellen'' means:', '["I made a coffee","I would like to order a coffee","I drink coffee daily","I don''t like coffee"]'::jsonb, 1, 'A2'),
  ('placement', 7, 'Which preposition uses Dativ? ''Ich bin ___ Hause.''', '["in","auf","zu","an"]'::jsonb, 2, 'A2'),
  ('placement', 8, 'What does ''Geschwister'' mean?', '["Parents","Siblings","Friends","Grandparents"]'::jsonb, 1, 'A2'),
  ('placement', 9, 'Choose the correct sentence:', '["Ich habe gestern ins Kino gegangen.","Ich bin gestern ins Kino gegangen.","Ich war gestern ins Kino gegangen.","Ich hatte gestern ins Kino gegangen."]'::jsonb, 1, 'A2'),
  ('placement', 10, 'Complete: ''Wenn ich reich ___, würde ich reisen.''', '["wäre","bin","war","sei"]'::jsonb, 0, 'B1'),
  ('placement', 11, 'What is a ''Nebensatz''?', '["Main clause","Subordinate clause","Question","Imperative"]'::jsonb, 1, 'B1'),
  ('placement', 12, '''Er hat sich über das Geschenk gefreut'' — ''sich freuen über'' requires:', '["Nominativ","Genitiv","Dativ","Akkusativ"]'::jsonb, 3, 'B1'),
  ('placement', 13, 'Which is correct? ''Das Buch, ___ ich lese, ist spannend.''', '["der","die","das","dem"]'::jsonb, 2, 'B1'),
  ('placement', 14, 'What does ''obwohl'' mean?', '["because","although","therefore","before"]'::jsonb, 1, 'B1'),
  ('placement', 15, '''Je mehr man übt, ___ besser wird man.''', '["so","desto","als","wie"]'::jsonb, 1, 'B2'),
  ('placement', 16, 'What is the Konjunktiv II of ''können''?', '["konnte","könnte","kann","gekonnt"]'::jsonb, 1, 'B2'),
  ('placement', 17, 'Choose the correct passive: ''Das Haus ___ letztes Jahr gebaut.''', '["hat","ist","wurde","wird"]'::jsonb, 2, 'B2'),
  ('placement', 18, '''Anstatt zu arbeiten, ___ er den ganzen Tag.''', '["schlief","schlafen","geschlafen","schlafend"]'::jsonb, 0, 'B2'),
  ('placement', 19, 'What does ''Es lässt sich nicht leugnen'' mean?', '["It can be repeated","It cannot be denied","It should be forgotten","It must be changed"]'::jsonb, 1, 'B2')
ON CONFLICT (assessment_id, position) DO UPDATE SET prompt = EXCLUDED.prompt, options = EXCLUDED.options, correct_index = EXCLUDED.correct_index, level = EXCLUDED.level;
