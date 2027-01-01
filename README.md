# GERMAN LANGUAGE SCHOOL — website

Public website and student portal for German Language School (Kabeza, opposite Kanombe Sector Office, Kigali, Rwanda).

**Live site:** https://germanlanguageschool.site (also still served at https://germanlangschool.vercel.app)

Visitors can browse courses, take the placement test, watch lessons with quizzes, register for classes and verify certificates.
Students can sign in to see their level, weekly assignments, results, registrations and certificates, and chat with the school.
Administrators manage registrations, students' official levels, certificates and the live chat.

> Operations runbook (deploying, database migrations, backups, admin setup): [docs/OPERATIONS.md](docs/OPERATIONS.md)

---

## Architecture

| Layer | Technology |
| --- | --- |
| Front end | React 18, TypeScript, Vite 5, Tailwind CSS, shadcn/ui (Radix), framer-motion, react-router 6 |
| Back end | Supabase (PostgreSQL with Row Level Security, Auth, Realtime, Edge Functions) |
| Hosting | Vercel (static build, every route rewritten to `index.html`) |
| Email | Resend, called from the `send-registration-email` Edge Function |

There is no custom server. The browser talks to Supabase with the **public anon key**. Security comes from
Row Level Security policies and `SECURITY DEFINER` database functions, not from hidden front-end code.

```
src/
  pages/            one file per route (loaded on demand)
  components/       shared UI; components/admin/ = admin dashboard tabs
  components/ui/    shadcn/ui primitives
  lib/              assessments.ts (quiz API), certificate.ts (SVG/PNG certificate)
  config/site.ts    intake date, WhatsApp number, official URL, certificate disclaimer
  integrations/supabase/  client + generated database types
supabase/
  migrations/       SQL migrations, applied in file-name order
  rollback/         undo scripts for the newest migrations (data is kept)
  review/           read-only queries to run before migrations
  seed/             assessments.json: the question bank (source of migration 3's data)
  functions/        Edge Functions
  tests/            database security + rollback tests (PGlite)
tests/browser/      Playwright checks (Supabase fully mocked)
scripts/            maintenance scripts (question-bank extraction / seed generation)
```

### Roles and security model

* **Roles** live in `public.user_roles` (`admin`, `moderator`, `user`) and are checked with `public.has_role()`.
  No policy lets a user write to `user_roles`, so **nobody can make themselves admin** from the website;
  admins are assigned in SQL (see [docs/OPERATIONS.md](docs/OPERATIONS.md#make-an-account-admin)).
* **Levels:** `requested_level` (what the student or placement test asks for) is separate from `level`
  (the **official** level). A trigger lets only admins change `level`.
* **Certificates** are created only by admins through `issue_certificate()`, have a unique number
  (`GLS-YYYY-XXXXXXXXXX`) and can be revoked. `/verify` uses `verify_certificate()`, which takes an exact
  number and returns only name, level, date and status. Certificates are **internal school certificates,
  not Goethe-Institut, ÖSD or telc certificates**, and say so.
* **Quizzes** (after migration 3): questions and answers live in the database; the browser receives
  questions only, and `submit_assessment()` grades on the server and records the result. Students cannot
  insert scores. A weekly-assignment score of 80%+ only *suggests* the next level; a teacher decides.
* **Chat:** students see and write only their own conversation; the sender is stamped by the database;
  only admins reply as "Admin" and mark conversations read.

## Local setup

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env     # if .env is missing; the values are public (see below)
npm run dev              # http://localhost:8080
```

### Environment variables

| Name | Where | Secret? | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | `.env`, Vercel | No | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env`, Vercel | No (anon key, protected by RLS) | Supabase anon key |
| `VITE_SUPABASE_PROJECT_ID` | `.env`, Vercel | No | Supabase project ref |
| `VITE_SITE_URL` | optional | No | Overrides the official URL used in certificate links (default `https://germanlanguageschool.site`) |
| `RESEND_API_KEY` | Supabase Edge Function secrets **only** | **Yes** | Sending registration emails |
| `RESEND_FROM`, `REGISTRATION_EMAIL_TO` | Supabase Edge Function secrets | No | Sender and recipient of registration emails |

**Never** put the Supabase service-role key, database password, Resend key or any private token in
`.env`, the repository or Vercel's `VITE_*` variables: everything starting with `VITE_` is shipped to every visitor.

## Testing

```bash
npx tsc -p tsconfig.app.json --noEmit   # type check
npm run lint                            # ESLint (0 errors expected)
npm test                                # unit tests (Vitest)
npm run test:db                         # database security + rollback tests (real PostgreSQL via PGlite, offline)
npm run dev &  npm run test:browser     # browser checks against the dev server (Supabase mocked)
npm run build                           # production build
```

What each suite proves:

* **Unit tests:** placement thresholds match the database, API wrappers, question bank integrity,
  certificate links/disclaimer/escaping.
* **Database tests** apply every migration to an empty PostgreSQL with Supabase-like roles and try real
  attacks as visitor, student and admin (self-promotion, fake scores, faking admin chat messages, reading
  answers, issuing certificates, …). They also apply each migration twice and run the undo scripts.
* **Browser tests** drive Chrome against the dev server with **all Supabase traffic mocked**. They prove the
  screens send the right requests and render correctly on phone/tablet/desktop; they do **not** prove the
  live database behaves the same (that is what the database tests and the production checks are for).

## Deployment

Production is the Vercel project **german-language-school** (team *german-130c*), built from the `main`
branch of `shamiclovis00/GERMAN-LANGUAGE-SCHOOL`. Every push to `main` deploys to production; other branches
get preview URLs. Full checklist: [docs/OPERATIONS.md](docs/OPERATIONS.md#vercel).

**Database migrations must be applied before** merging front-end code that depends on them; see the
migration order in the runbook.

## Updating content

* Next intake date and WhatsApp number: `src/config/site.ts`.
* Quiz questions: edit `supabase/seed/assessments.json`, run `npm run seed:assessments`, then apply the
  regenerated section of the migration (it upserts, so it can be re-run).
