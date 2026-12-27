-- READ-ONLY review queries. Nothing here changes or deletes data.
-- Run in the Supabase dashboard → SQL Editor, one block at a time.
-- Run these BEFORE applying the 20261225 migrations and keep the results:
-- they are the "before" picture. Query 4 also works afterwards.

-- 0. Pre-flight: the live security policies (compare with supabase/migrations).
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;

-- 1. Who is an admin today?
SELECT ur.user_id, u.email, ur.role
FROM public.user_roles ur
JOIN auth.users u ON u.id = ur.user_id
ORDER BY u.email;

-- 2. Registration status summary. Anything other than pending/approved/rejected
--    is unusual. There is no history of who approved what yet, so review every
--    non-pending row against your own records.
SELECT status, count(*) FROM public.registrations GROUP BY status ORDER BY status;

SELECT id, created_at, full_name, email, phone, level, status, user_id
FROM public.registrations
WHERE status <> 'pending'
ORDER BY created_at DESC;

-- 3. Registrations linked to an account whose email differs from the
--    registration email (could mean a registration attached to someone else).
SELECT r.id, r.created_at, r.full_name, r.email AS registration_email,
       u.email AS account_email, r.status
FROM public.registrations r
JOIN auth.users u ON u.id = r.user_id
WHERE lower(r.email) <> lower(u.email)
ORDER BY r.created_at DESC;

-- 4. Every certificate that exists. Under the old rules students created these
--    themselves, so none of them was approved by an admin.
SELECT c.id, c.issued_at, c.full_name, c.level, u.email,
       p.level AS profile_level,
       round(avg(q.score::numeric / nullif(q.total, 0)) * 100) AS avg_quiz_pct,
       count(q.id) AS quizzes
FROM public.certificates c
JOIN auth.users u ON u.id = c.user_id
LEFT JOIN public.profiles p ON p.id = c.user_id
LEFT JOIN public.quiz_results q ON q.user_id = c.user_id
GROUP BY c.id, u.email, p.level
ORDER BY c.issued_at DESC;

-- 5. Student levels above A1. Students could set these themselves (placement
--    test, assignment auto-promotion, or direct requests). Confirm each one.
SELECT p.id, u.email, p.full_name, p.level, p.created_at
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.level IS DISTINCT FROM 'A1'
ORDER BY p.level DESC, p.full_name;

-- 6. Chat messages shown as "Admin". The table does not record who sent a
--    message, so one a student faked cannot be told apart automatically.
--    Before this update the site had no admin reply screen, so any row here deserves a look.
SELECT m.id, m.created_at, u.email AS conversation_of, m.message
FROM public.chat_messages m
JOIN auth.users u ON u.id = m.user_id
WHERE m.is_admin = true
ORDER BY m.created_at DESC;

-- 7. (before migration 3) Quiz results that will be kept but marked
--    "not verified" because the browser scored them. Unusually high
--    counts or perfect scores for one student are worth a look.
SELECT u.email, count(*) AS results, round(avg(q.score::numeric / nullif(q.total, 0)) * 100) AS avg_pct,
       count(*) FILTER (WHERE q.score = q.total) AS perfect
FROM public.quiz_results q
JOIN auth.users u ON u.id = q.user_id
GROUP BY u.email
ORDER BY results DESC;

-- 8. Objects that migration 3 creates. All should be absent before it runs
--    (expect 0 rows). If any exist, stop and compare them with the migration.
SELECT 'table' AS kind, table_name AS name FROM information_schema.tables
 WHERE table_schema = 'public' AND table_name IN ('assessments', 'assessment_questions')
UNION ALL
SELECT 'function', routine_name FROM information_schema.routines
 WHERE routine_schema = 'public' AND routine_name IN ('get_assessment', 'get_weekly_assignment', 'submit_assessment', 'mark_conversation_read');

-- 9. Row counts to compare before and after each migration (must not drop).
SELECT (SELECT count(*) FROM public.registrations) AS registrations,
       (SELECT count(*) FROM public.profiles) AS profiles,
       (SELECT count(*) FROM public.quiz_results) AS quiz_results,
       (SELECT count(*) FROM public.certificates) AS certificates,
       (SELECT count(*) FROM public.chat_messages) AS chat_messages,
       (SELECT count(*) FROM public.user_roles) AS user_roles;
