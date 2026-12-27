-- Fix for the garbled quiz content written on 2026-12-27 (migration 3 pasted twice:
-- once correctly, once garbled by a Windows PowerShell encoding error).
-- Changes ONLY public.assessments / public.assessment_questions. No student data.
-- Runs as one transaction: either everything below happens, or nothing does.
BEGIN;

-- Guard 1: stop if THIS script was garbled in transit (literal ö must equal U+00F6).
DO $$ BEGIN
  IF 'ö–' <> U&'\00F6\2013' THEN
    RAISE EXCEPTION 'Script text is garbled (encoding). Nothing was changed.';
  END IF;
END $$;

-- Guard 2: stop if any student result points at a garbled quiz.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.quiz_results WHERE assessment_id IN ('lesson:German Alphabet â€“ Full Guide', 'lesson:Numbers 1â€“100 in German')) THEN
    RAISE EXCEPTION 'A quiz result references a garbled quiz. Nothing was changed.';
  END IF;
END $$;

-- 1. Remove the 2 duplicate quizzes stored under garbled IDs (their 10 questions go with them).
DELETE FROM public.assessment_questions WHERE assessment_id IN ('lesson:German Alphabet â€“ Full Guide', 'lesson:Numbers 1â€“100 in German');
DELETE FROM public.assessments WHERE id IN ('lesson:German Alphabet â€“ Full Guide', 'lesson:Numbers 1â€“100 in German');

-- 2. Rewrite the text of the 12 genuine quizzes and their 75 questions from the original file
--    (same upsert as migration 3; matches on id / position, never creates new IDs).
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

-- 3. Check: exactly 12 quizzes and 75 questions, none garbled; otherwise undo everything.
DO $$ BEGIN
  IF (SELECT count(*) FROM public.assessments) <> 12
     OR (SELECT count(*) FROM public.assessment_questions) <> 75
     OR EXISTS (SELECT 1 FROM public.assessments WHERE id || title || coalesce(level, '') ~ U&'\00C3|\00E2\20AC|\00C2')
     OR EXISTS (SELECT 1 FROM public.assessment_questions WHERE prompt || options::text || coalesce(level, '') ~ U&'\00C3|\00E2\20AC|\00C2')
  THEN
    RAISE EXCEPTION 'Check failed after the fix. Everything was rolled back.';
  END IF;
END $$;

COMMIT;

-- Result (read-only)
SELECT (SELECT count(*) FROM public.assessments) AS quizzes,
       (SELECT count(*) FROM public.assessment_questions) AS questions,
       (SELECT count(*) FROM public.quiz_results) AS quiz_results,
       (SELECT count(*) FROM public.registrations) AS registrations,
       (SELECT count(*) FROM public.profiles) AS profiles,
       (SELECT count(*) FROM public.certificates) AS certificates;
