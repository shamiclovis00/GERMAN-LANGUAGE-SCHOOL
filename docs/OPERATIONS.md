# Operations runbook

Supabase project: **pfebumlfjqadipsgeupq** (check this ref in the dashboard URL before every database action).
Official site: **https://germanlanguageschool.site** (also served at https://germanlangschool.vercel.app)

Rules that always apply:
never reset the production database, never disable Row Level Security, never delete student records,
never commit the service-role key, database password or other private tokens.

---

## 1. Vercel

Project **german-language-school**, team **german-130c**, repository `shamiclovis00/GERMAN-LANGUAGE-SCHOOL`.

1. **Git connection:** Project → Settings → Git: connected repository `shamiclovis00/GERMAN-LANGUAGE-SCHOOL`,
   **Production Branch = `main`**. (Pushes to `main` then deploy to production automatically; other branches get previews.)
2. **Build settings** (also in `vercel.json`): Framework *Vite*, Build `npm run build`, Output `dist`.
3. **Environment variables** (Settings → Environment Variables, for *Production* and *Preview*):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` with the values from `.env`.
   Redeploy after adding them (they are baked in at build time).
4. **Public access:** Settings → Deployment Protection → *Vercel Authentication*: **Disabled**, or
   "Standard Protection" (protects previews only). If production URLs redirect to a Vercel login page, this is the setting.
5. **Domain:** Settings → Domains → Add `germanlangschool.vercel.app` → assign to **Production**.
   (If Vercel says the name is taken, it is attached to another project of yours: remove it there first.)
6. **Check:** open https://germanlangschool.vercel.app in a private window. `/`, `/courses`, `/contact`,
   `/login`, `/verify`, `/dashboard` (redirects to login when signed out) and `/admin` must load without a Vercel login.

## 2. Supabase Auth settings

Authentication → URL Configuration:

* **Site URL:** `https://germanlangschool.vercel.app`
* **Redirect URLs:** `https://germanlanguageschool.site/**`, `https://www.germanlanguageschool.site/**`,
  `https://germanlangschool.vercel.app/**` and, for development, `http://localhost:8080/**`.
  (Optionally `https://*-german-130c.vercel.app/**` for preview deployments.)

Email confirmation links and password-reset links (`/reset-password`) only work for URLs in this list.
Authentication → Providers → Email: keep "Confirm email" **on**.

## 3. Backups (before any migration)

Choose at least one, and confirm it finished before continuing:

* **Dashboard:** Database → Backups. Paid plans have daily backups / point-in-time recovery; note the latest restore point.
* **pg_dump** (free plan; needs the database password, which stays on your machine):
  ```bash
  # Connection string: Project Settings -> Database -> Connection string (URI, session pooler)
  pg_dump "postgresql://postgres.pfebumlfjqadipsgeupq:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres" \
    --schema=public --schema=auth --no-owner -Fc -f gls-backup-$(date +%F).dump
  ```
  Keep the file private (it contains student data). Never commit it.
* **Minimum fallback:** Table Editor → export each table (`registrations`, `profiles`, `quiz_results`,
  `certificates`, `chat_messages`, `user_roles`) as CSV.

### 3a. Backups when the database is managed through Lovable Cloud

The production database (`pfebumlfjqadipsgeupq`) is hosted by Lovable Cloud. There is no Supabase dashboard
login or database password, so `pg_dump` and dashboard restore points are not available. Use, in order:

1. **Lovable → Cloud → Database:** for each table (`registrations`, `profiles`, `quiz_results`,
   `certificates`, `chat_messages`, `user_roles`) open it and export/download all rows as CSV.
   Open each file and check that its row count matches review query 9. (The table list shows estimated counts,
   which can read 0 when rows exist.)
2. **Lovable → Cloud → Users:** note how many accounts exist and who the admins are. Auth accounts are not part
   of the table export and are not changed by the migrations.
3. If Lovable offers a backup or restore point under Database → Manage, take one and note its time as well.
4. Store the files privately, off the repository; they contain student names, emails and phone numbers.

**Recovery:** for a policy or function problem, run the undo scripts (newest first) in the Lovable SQL editor.
They keep every row. For damaged data, re-insert the affected rows from the CSV export (keeping the original
`id` values), or ask Lovable support to restore from their backup.

### 3b. The old Lovable site shares this database

`https://germanlanguageschool1.lovable.app` serves the original Lovable build against the same database. After
the migrations:

* its registration form keeps working (it inserts pending registrations, which stay allowed);
* its quizzes stop saving (migration 3 removes direct inserts into `quiz_results`), but it still shows
  "Quiz saved!" because it does not check for the error;
* its placement test can no longer change a student's level (migration 2 makes `level` teacher-controlled);
* it still advertises Musanze and the old copy.

Plan: change the auth Site URL to the official domain first (section 2), then unpublish the Lovable site
(Lovable → Publish → Unpublish) once the official site has passed the production checks. Unpublishing does not
touch the database.

## 4. Database migrations

Pending migrations, **in this order** (each file is idempotent: re-running it is safe):

| File | Status | What it does |
| --- | --- | --- |
| `20261225120000_harden_registrations_and_chat.sql` | approved | registrations can't be pre-approved or attached to others; students can't post as Admin |
| `20261225130000_academic_levels_and_certificates.sql` | approved | official vs requested level, admin-only certificates with numbers, revocation, `/verify`, status audit |
| `20261225140000_server_graded_assessments_and_chat.sql` | approved | question bank in the database, server grading, one attempt per weekly assignment, chat sender + read tracking |

### Procedure

1. Confirm the project ref is `pfebumlfjqadipsgeupq` (SQL Editor URL).
2. Take a backup (section 3).
3. Run `supabase/review/review_existing_records.sql` in the SQL Editor, one query at a time. Save the outputs
   (especially query 9: row counts). Look at: existing admins (1), non-pending registrations (2), certificates (4)
   — these will be marked *unverified* — profiles above A1 (5), "Admin" chat messages (6), quiz results (7).
4. Paste and run migration 1, then migration 2 and then migration 3, each as a whole file.
5. Re-run query 9: no count may be lower than before.
6. Merge the front-end (`production-finalization` → `main`) **only after** the migrations it needs are applied.
   The current branch needs all three; with only 1 and 2 applied, quizzes show "Quizzes are being upgraded".
7. Production checks (section 7).

### Rollback

Undo scripts are in `supabase/rollback/`; run the newest first. They remove the new functions, triggers and
policies and restore the previous policies; **they keep every column and row**, so a migration can be re-applied
later. Then redeploy the previous front-end (Vercel → Deployments → previous production deployment → *Promote*).
If data itself was damaged, restore from the backup taken in step 2.

## 5. Make an account admin

1. Sign up on the website with the admin's email and confirm it.
2. SQL Editor:
   ```sql
   -- find the account
   SELECT id, email, created_at FROM auth.users WHERE email = 'you@example.com';
   -- grant admin (safe to run twice)
   INSERT INTO public.user_roles (user_id, role)
   SELECT id, 'admin' FROM auth.users WHERE email = 'you@example.com'
   ON CONFLICT DO NOTHING;
   -- list admins
   SELECT u.email, r.role FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id;
   ```
3. Sign out and in again; the **Admin** button appears in the menu.

To remove admin: `DELETE FROM public.user_roles WHERE role = 'admin' AND user_id = (SELECT id FROM auth.users WHERE email = '...');`
(this deletes the role only, not the account).

## 6. Registration emails (Edge Function)

Secrets (Edge Functions → Secrets, never in the repo): `RESEND_API_KEY`, `RESEND_FROM`
(e.g. `German Language School <noreply@your-verified-domain>`; the domain must be verified in Resend),
`REGISTRATION_EMAIL_TO` (school inbox). Redeploy `send-registration-email` after code changes
(Edge Functions → the function → deploy, or `supabase functions deploy send-registration-email`).
The registration itself is saved even if the email fails.

## 7. Production checks after a deploy

Use **test accounts**, never real students' accounts. Delete nothing afterwards except your own test rows, if desired.

1. Visitor: `/`, `/courses`, `/contact`, `/verify` load; placement test runs and shows a level.
2. Register for a class as a visitor → appears in Admin → Registrations as *pending*.
3. Sign up a test student, confirm email, sign in; reload: still signed in. Sign out works.
4. "Forgot your password?" → email → `/reset-password` → new password works.
5. Student: dashboard shows official level A1; lesson quiz → result saved; weekly assignment → one attempt only.
6. Student opens live chat, sends a message → Admin → Live chat shows it as unread; reply appears for the student.
7. Admin: approve the registration (shows "by <admin> · date"), set the official level, issue a certificate.
8. Student: certificate visible; PNG/SVG download; its `/verify?code=…` shows **Valid**.
9. Admin revokes → `/verify` shows **revoked**. Re-issue → valid with a new number.
10. Student account cannot open `/admin` ("Admins only").

## 8. Temporary deployment cleanup

A temporary copy runs at `https://german-language-school-mk.vercel.app` (Vercel team *isoko-groups*, project
`german-language-school-mk`). Delete **only that project**, and only after section 7 passes on the official URL:
Vercel → isoko-groups → german-language-school-mk → Settings → Delete Project.
Never delete the official repository, the official Vercel project or the Supabase project.

## 9. Repository hygiene

* The repository should be **private** (GitHub → Settings → General → Danger zone → Change visibility).
  It contains no secrets (the anon key is public by design), but a private repo hides the schema and history.
* `.env` contains only public values; `.env.local`, `.vercel/` and test output are ignored.
* If a secret is ever committed: rotate it first (Supabase → API keys / database password, Resend), then remove it from history.

## 10. School location

The school's only physical location is **Kabeza, opposite Kanombe Sector Office, Kigali**, plus online classes.
The former Musanze branch is no longer active and is not shown on the website.
