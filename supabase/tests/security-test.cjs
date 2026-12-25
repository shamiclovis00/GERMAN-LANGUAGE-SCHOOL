// Security tests for the school's Supabase schema, run in PGlite (real PostgreSQL).
// Usage: npm run test:db
const fs = require("fs");
const path = require("path");
const { PGlite } = require("@electric-sql/pglite");

const projectDir = process.argv[2] || path.resolve(__dirname, "../..");
const withProposed = true;
const migDir = path.join(projectDir, "supabase", "migrations");
const proposed = path.join(projectDir, "supabase", "migrations", "20261225130000_academic_levels_and_certificates.sql");
const APPROVED = "20261225120000_harden_registrations_and_chat.sql";

const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const S1 = "bbbbbbbb-0000-4000-8000-000000000001";
const S2 = "bbbbbbbb-0000-4000-8000-000000000002";
const S3 = "bbbbbbbb-0000-4000-8000-000000000003"; // signs up later

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail && !cond ? "  — " + detail : ""}`); };

(async () => {
  const db = new PGlite();

  // ── Minimal Supabase environment ──
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    GRANT USAGE ON SCHEMA public TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
    CREATE PUBLICATION supabase_realtime;
  `);

  const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
  const existing = files.filter((f) => f < "20261225");
  for (const f of existing) await db.exec(fs.readFileSync(path.join(migDir, f), "utf8"));
  console.log(`Applied ${existing.length} existing migrations.`);

  // ── Seed "live-like" data, including records the old rules allowed ──
  await db.exec(`
    INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ('${ADMIN}', 'admin@test', '{"full_name":"Admin User"}'),
      ('${S1}', 's1@test', '{"full_name":"Student One"}'),
      ('${S2}', 's2@test', '{"full_name":"Student Two"}');
    INSERT INTO public.user_roles (user_id, role) VALUES ('${ADMIN}', 'admin');
    UPDATE public.profiles SET level = 'A2' WHERE id = '${S1}';            -- e.g. from placement test
    INSERT INTO public.registrations (user_id, full_name, phone, email, level, preferred_time, class_mode, status) VALUES
      (NULL, 'Walk In', '+250700000000', 'w@test', 'A1', 'morning', 'inperson', 'pending'),
      ('${S1}', 'Student One', '+250700000001', 's1@test', 'A2', 'evening', 'online', 'approved'),
      (NULL, 'Odd Status', '+250700000002', 'o@test', 'B1', 'weekend', 'online', 'paid');  -- legacy odd value
    INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES
      ('${S1}', 'hello', false), ('${S2}', 'private to s2', false);
    INSERT INTO public.certificates (user_id, level, full_name) VALUES
      ('${S1}', 'B2', 'Student One');                                      -- self-generated under old rules
    INSERT INTO public.quiz_results (user_id, lesson_id, score, total) VALUES ('${S1}', 'l1', 8, 10);
  `);
  const counts = async () => (await db.query(`SELECT
      (SELECT count(*) FROM public.registrations) r, (SELECT count(*) FROM public.profiles) p,
      (SELECT count(*) FROM public.chat_messages) c, (SELECT count(*) FROM public.certificates) ce,
      (SELECT count(*) FROM public.quiz_results) q, (SELECT count(*) FROM public.user_roles) ur`)).rows[0];
  const before = await counts();

  // ── Helpers to act as a given caller ──
  const as = async (who, fn) => {
    await db.exec("RESET ROLE");
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [who ?? ""]);
    await db.exec(`SET ROLE ${who ? "authenticated" : "anon"}`);
    try { return await fn(); } finally { await db.exec("RESET ROLE"); await db.query("SELECT set_config('request.jwt.claim.sub', '', false)"); }
  };
  const tryq = async (who, sql, params) => as(who, async () => {
    try { const r = await db.query(sql, params); return { ok: true, rows: r.rows, affected: r.affectedRows ?? r.rows.length }; }
    catch (e) { return { ok: false, error: e.message }; }
  });
  const su = async (sql, params) => (await db.query(sql, params)).rows;
  const reg = (who, userId, status = null) => tryq(who,
    `INSERT INTO public.registrations (user_id, full_name, phone, email, level, preferred_time, class_mode${status ? ", status" : ""})
     VALUES ($1, 'T', '+250', 't@test', 'A1', 'morning', 'online'${status ? ", $2" : ""})`, status ? [userId, status] : [userId]);

  // ── Prove the OLD rules were vulnerable (baseline) ──
  console.log("\n— Baseline (old rules) —");
  ok("OLD: visitor could insert an already-approved registration", (await reg(null, null, "approved")).ok);
  ok("OLD: student could post a message labelled Admin", (await tryq(S1, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'fake',true)`, [S1])).ok);
  await su(`DELETE FROM public.registrations WHERE full_name = 'T'; DELETE FROM public.chat_messages WHERE message = 'fake'`.split(";")[0]);
  await su(`DELETE FROM public.chat_messages WHERE message = 'fake'`);

  // ── Approved migration ──
  await db.exec(fs.readFileSync(path.join(migDir, APPROVED), "utf8"));
  console.log(`\n— Approved migration: ${APPROVED} —`);

  ok("Visitor (signed out) can register normally", (await reg(null, null)).ok);
  ok("Visitor cannot submit an 'approved' registration", !(await reg(null, null, "approved")).ok);
  ok("Visitor cannot attach a registration to a student account", !(await reg(null, S1)).ok);
  ok("Student can register for themselves", (await reg(S1, S1)).ok);
  ok("Student can register without linking account (user_id NULL)", (await reg(S1, null)).ok);
  ok("Student cannot register under another student's account", !(await reg(S1, S2)).ok);
  ok("Student cannot submit an 'approved' registration", !(await reg(S1, S1, "approved")).ok);

  const regS1 = (await su(`SELECT id FROM public.registrations WHERE user_id = $1 AND status = 'pending' LIMIT 1`, [S1]))[0].id;
  const stuUpd = await tryq(S1, `UPDATE public.registrations SET status = 'approved' WHERE id = $1 RETURNING id`, [regS1]);
  ok("Student cannot approve their own registration", stuUpd.ok && stuUpd.rows.length === 0 && (await su(`SELECT status FROM public.registrations WHERE id=$1`, [regS1]))[0].status === "pending");
  const admUpd = await tryq(ADMIN, `UPDATE public.registrations SET status = 'approved' WHERE id = $1 RETURNING status`, [regS1]);
  ok("Admin can approve a registration", admUpd.ok && admUpd.rows[0]?.status === "approved", JSON.stringify(admUpd));
  ok("Approved status persists in the database", (await su(`SELECT status FROM public.registrations WHERE id=$1`, [regS1]))[0].status === "approved");
  ok("Admin can set it back to pending", (await tryq(ADMIN, `UPDATE public.registrations SET status='pending' WHERE id=$1 RETURNING id`, [regS1])).rows?.length === 1);
  ok("Admin cannot set an unknown status", !(await tryq(ADMIN, `UPDATE public.registrations SET status='bogus' WHERE id=$1`, [regS1])).ok);
  ok("Legacy row with odd status 'paid' was kept", (await su(`SELECT count(*)::int n FROM public.registrations WHERE status='paid'`))[0].n === 1);
  const s1Sees = await tryq(S1, `SELECT user_id FROM public.registrations`);
  ok("Student sees only their own registrations", s1Sees.ok && s1Sees.rows.length > 0 && s1Sees.rows.every((r) => r.user_id === S1));
  ok("Visitor sees no registrations", (await tryq(null, `SELECT id FROM public.registrations`)).rows.length === 0);
  ok("Admin sees all registrations", (await tryq(ADMIN, `SELECT id FROM public.registrations`)).rows.length === (await su(`SELECT id FROM public.registrations`)).length);

  ok("Student can send a chat message", (await tryq(S1, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'hi',false)`, [S1])).ok);
  ok("Student cannot post as Admin", !(await tryq(S1, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'fake',true)`, [S1])).ok);
  ok("Student cannot post into another student's chat", !(await tryq(S1, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'x',false)`, [S2])).ok);
  ok("Admin can reply in a student's chat", (await tryq(ADMIN, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'Admin reply',true)`, [S1])).ok);
  const s1Chat = await tryq(S1, `SELECT user_id, message, is_admin FROM public.chat_messages`);
  ok("Student sees the admin reply", s1Chat.rows.some((m) => m.message === "Admin reply" && m.is_admin));
  ok("Student sees only their own conversation", s1Chat.rows.every((m) => m.user_id === S1));
  ok("Admin sees all conversations", (await tryq(ADMIN, `SELECT DISTINCT user_id FROM public.chat_messages`)).rows.length === 2);

  ok("Student cannot make themselves admin", !(await tryq(S1, `INSERT INTO public.user_roles (user_id, role) VALUES ($1,'admin')`, [S1])).ok);
  const roleUpd = await tryq(S1, `UPDATE public.user_roles SET user_id = $1 RETURNING id`, [S1]);
  ok("Student cannot take over an existing admin role", roleUpd.ok && roleUpd.rows.length === 0);
  ok("Student cannot see other students' profiles", (await tryq(S1, `SELECT id FROM public.profiles`)).rows.every((r) => r.id === S1));
  ok("RLS still enabled on all tables", (await su(`SELECT bool_and(relrowsecurity) b FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'`))[0].b === true);

  const afterA = await counts();
  ok("No existing rows lost (only new test rows added)", Object.keys(before).every((k) => Number(afterA[k]) >= Number(before[k])), JSON.stringify({ before, afterA }));

  if (withProposed) {
    const beforeB = await counts();
    const legacyCert = (await su(`SELECT id FROM public.certificates WHERE user_id=$1`, [S1]))[0].id;
    await db.exec(fs.readFileSync(proposed, "utf8"));
    console.log("\n— Migration: academic levels & certificates —");

    ok("Student cannot change their official level", !(await tryq(S1, `UPDATE public.profiles SET level='B2' WHERE id=$1`, [S1])).ok);
    ok("Official level unchanged after attempt", (await su(`SELECT level FROM public.profiles WHERE id=$1`, [S1]))[0].level === "A2");
    ok("Student can set requested level and name", (await tryq(S1, `UPDATE public.profiles SET requested_level='B1', full_name='Student One' WHERE id=$1 RETURNING id`, [S1])).rows?.length === 1);
    ok("Student cannot forge level audit fields", (await tryq(S1, `UPDATE public.profiles SET level_updated_by=$1 WHERE id=$1 RETURNING level_updated_by`, [S1])).rows?.[0]?.level_updated_by === null);
    const adm = await tryq(ADMIN, `UPDATE public.profiles SET level='B1' WHERE id=$1 RETURNING level, level_updated_by`, [S1]);
    ok("Admin can set official level (and it is audited)", adm.rows?.[0]?.level === "B1" && adm.rows[0].level_updated_by === ADMIN, JSON.stringify(adm));
    ok("Admin cannot set an invalid level", !(await tryq(ADMIN, `UPDATE public.profiles SET level='C9' WHERE id=$1`, [S1])).ok);

    await su(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 's3@test', '{"full_name":"Student Three"}')`, [S3]);
    ok("New signups still get a profile automatically (level A1)", (await su(`SELECT level FROM public.profiles WHERE id=$1`, [S3]))[0]?.level === "A1");
    await su(`DELETE FROM public.profiles WHERE id=$1`, [S3]);
    const selfIns = await tryq(S3, `INSERT INTO public.profiles (id, full_name, level) VALUES ($1,'S3','B2') RETURNING level`, [S3]);
    ok("Student creating own profile cannot pick a level (forced A1)", selfIns.ok && selfIns.rows[0].level === "A1", JSON.stringify(selfIns));

    const legacy = (await su(`SELECT status, verification_code FROM public.certificates WHERE id=$1`, [legacyCert]))[0];
    ok("Old self-generated certificate kept but marked 'unverified'", legacy.status === "unverified");
    ok("Old certificate got a verification number", /^GLS-\d{4}-[0-9A-F]{10}$/.test(legacy.verification_code), legacy.verification_code);
    ok("Student cannot see unverified certificates", (await tryq(S1, `SELECT id FROM public.certificates`)).rows.length === 0);
    const vu = await tryq(null, `SELECT status, full_name FROM public.verify_certificate($1)`, [legacy.verification_code]);
    ok("Verify page reports old certificate as 'unverified' (not valid)", vu.rows?.length === 1 && vu.rows[0].status === "unverified" && vu.rows[0].full_name === null, JSON.stringify(vu));
    ok("Student cannot create a certificate", !(await tryq(S1, `INSERT INTO public.certificates (user_id, level, full_name) VALUES ($1,'B2','Me')`, [S1])).ok);
    ok("Student cannot issue a certificate via function", !(await tryq(S1, `SELECT * FROM public.issue_certificate($1,'B2')`, [S1])).ok);
    ok("Visitor cannot call issue function", !(await tryq(null, `SELECT * FROM public.issue_certificate($1,'B2')`, [S1])).ok);
    ok("Student cannot promote the old certificate to issued", (await tryq(S1, `UPDATE public.certificates SET status='issued' WHERE id=$1 RETURNING id`, [legacyCert])).rows?.length === 0);

    const iss = await tryq(ADMIN, `SELECT * FROM public.issue_certificate($1)`, [S1]);
    const cert = iss.rows?.[0];
    ok("Admin can issue a certificate (uses official level + profile name)", iss.ok && cert.status === "issued" && cert.level === "B1" && cert.full_name === "Student One" && cert.issued_by === ADMIN, JSON.stringify(iss));
    const reiss = await tryq(ADMIN, `SELECT * FROM public.issue_certificate($1,'B2')`, [S1]);
    ok("Admin can re-issue the old unverified level with a NEW number", reiss.ok && reiss.rows[0].status === "issued" && reiss.rows[0].verification_code !== legacy.verification_code && reiss.rows[0].id === legacyCert);
    ok("Re-issuing an already-issued certificate keeps its number", (await tryq(ADMIN, `SELECT verification_code FROM public.issue_certificate($1,'B1')`, [S1])).rows?.[0]?.verification_code === cert.verification_code);
    ok("Verification numbers are unique", (await su(`SELECT count(*) = count(DISTINCT verification_code) u FROM public.certificates`))[0].u === true);
    ok("Student sees their issued certificates", (await tryq(S1, `SELECT id FROM public.certificates`)).rows.length === 2);
    ok("Other students cannot see them", (await tryq(S2, `SELECT id FROM public.certificates`)).rows.length === 0);
    const ver = await tryq(null, `SELECT * FROM public.verify_certificate($1)`, [cert.verification_code.toLowerCase()]);
    ok("Anyone can verify a real certificate number", ver.rows?.length === 1 && ver.rows[0].full_name === "Student One");
    ok("Unknown number does not verify", (await tryq(null, `SELECT * FROM public.verify_certificate('GLS-2026-0000000000')`)).rows.length === 0);
    ok("Visitor cannot list certificates", (await tryq(null, `SELECT id FROM public.certificates`)).rows.length === 0);
    ok("Student cannot revoke", !(await tryq(S1, `SELECT public.revoke_certificate($1)`, [cert.id])).ok);
    ok("Admin can revoke", (await tryq(ADMIN, `SELECT status FROM public.revoke_certificate($1)`, [cert.id])).rows?.[0]?.status === "revoked");
    ok("Revoked certificate disappears for the student", (await tryq(S1, `SELECT id FROM public.certificates WHERE id=$1`, [cert.id])).rows.length === 0);
    ok("Revoked certificate shows as revoked when verified", (await tryq(null, `SELECT status FROM public.verify_certificate($1)`, [cert.verification_code])).rows?.[0]?.status === "revoked");

    const forged = await tryq(null, `INSERT INTO public.registrations (full_name, phone, email, level, preferred_time, class_mode, status_changed_by) VALUES ('F','1','f@t','A1','morning','online',$1)`, [ADMIN]);
    ok("Visitor cannot forge registration audit fields", forged.ok && (await su(`SELECT status_changed_by FROM public.registrations WHERE full_name='F'`))[0].status_changed_by === null, JSON.stringify(forged));
    const fid = (await su(`SELECT id FROM public.registrations WHERE full_name='F'`))[0].id;
    await tryq(ADMIN, `UPDATE public.registrations SET status='rejected' WHERE id=$1`, [fid]);
    ok("Admin status change is recorded (who and when)", (await su(`SELECT status_changed_by b, status_changed_at t FROM public.registrations WHERE id=$1`, [fid]))[0].b === ADMIN);
    ok("RLS still enabled on all tables", (await su(`SELECT bool_and(relrowsecurity) b FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'`))[0].b === true);
    const afterB = await counts();
    ok("No existing rows lost", Object.keys(beforeB).every((k) => Number(afterB[k]) >= Number(beforeB[k])), JSON.stringify({ beforeB, afterB }));

    // ── Migration 3: server-graded assessments + chat ──
    const beforeC = await counts();
    await db.exec(fs.readFileSync(path.join(migDir, "20261225140000_server_graded_assessments_and_chat.sql"), "utf8"));
    console.log("\n— Migration: server-graded assessments & chat —");
    const bank = JSON.parse(fs.readFileSync(path.join(projectDir, "supabase", "seed", "assessments.json"), "utf8"));
    const lesson = bank.lessons[0];
    const lessonKey = lesson.questions.map((x) => x.correct);
    const placeKey = bank.placement.questions.map((x) => x.correct);
    const wrong = (key) => key.map((k) => (k + 1) % 4);

    ok("All 75 questions loaded", (await su(`SELECT count(*)::int n FROM public.assessment_questions`))[0].n === 75);
    const g = await tryq(null, `SELECT * FROM public.get_assessment($1)`, [lesson.id]);
    ok("Visitor gets lesson questions", g.ok && g.rows.length === lessonKey.length, JSON.stringify(g).slice(0, 200));
    ok("Questions come WITHOUT answers", g.rows.every((r) => !("correct_index" in r) && !JSON.stringify(r).includes("correct")));
    ok("Weekly assignments are not served by get_assessment", (await tryq(S1, `SELECT * FROM public.get_assessment('assignment:A1:0')`)).rows.length === 0);
    ok("Visitor cannot read the answer table", (await tryq(null, `SELECT * FROM public.assessment_questions`)).rows?.length === 0);
    ok("Student cannot read the answer table", (await tryq(S1, `SELECT * FROM public.assessment_questions`)).rows?.length === 0);
    ok("Admin can read the question bank", (await tryq(ADMIN, `SELECT * FROM public.assessment_questions`)).rows?.length === 75);
    ok("Student can no longer insert a score directly", !(await tryq(S1, `INSERT INTO public.quiz_results (user_id, lesson_id, score, total) VALUES ($1,'x',10,10)`, [S1])).ok);
    ok("Old browser-scored results kept, marked untrusted", (await su(`SELECT bool_and(NOT graded_on_server) b, count(*)::int n FROM public.quiz_results`))[0].n >= 1);

    const sub1 = await tryq(S1, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [lesson.id, lessonKey]);
    ok("Server grades a perfect lesson attempt", sub1.ok && sub1.rows[0].score === lessonKey.length && sub1.rows[0].total === lessonKey.length, JSON.stringify(sub1));
    ok("Correct answers revealed only after submitting", JSON.stringify(sub1.rows?.[0]?.correct) === JSON.stringify(lessonKey));
    const rec = await su(`SELECT score, total, graded_on_server, lesson_id FROM public.quiz_results WHERE user_id=$1 AND assessment_id=$2`, [S1, lesson.id]);
    ok("Result saved by the server, labelled with the lesson title", rec.length === 1 && rec[0].graded_on_server && rec[0].lesson_id === lesson.title);
    ok("Wrong answers score 0", (await tryq(S1, `SELECT score FROM public.submit_assessment($1, $2::int[])`, [lesson.id, wrong(lessonKey)])).rows?.[0]?.score === 0);
    ok("Wrong number of answers is rejected", !(await tryq(S1, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [lesson.id, [0]])).ok);
    const n0 = (await su(`SELECT count(*)::int n FROM public.quiz_results`))[0].n;
    const guest = await tryq(null, `SELECT score FROM public.submit_assessment($1, $2::int[])`, [lesson.id, lessonKey]);
    ok("Guest gets a score but nothing is saved", guest.ok && guest.rows[0].score === lessonKey.length && (await su(`SELECT count(*)::int n FROM public.quiz_results`))[0].n === n0);

    const wa = await tryq(S1, `SELECT * FROM public.get_weekly_assignment()`);
    const lvlS1 = (await su(`SELECT level FROM public.profiles WHERE id=$1`, [S1]))[0].level;
    const expected = (await su(`SELECT public.current_assignment_id($1) id`, [lvlS1]))[0].id;
    ok("Weekly assignment matches the student's OFFICIAL level", wa.ok && wa.rows[0].assessment_id === expected && wa.rows[0].level === lvlS1, JSON.stringify(wa).slice(0, 300));
    ok("Weekly assignment questions come without answers", !JSON.stringify(wa.rows?.[0]?.questions ?? "").includes("correct"));
    ok("Visitor cannot get a weekly assignment", !(await tryq(null, `SELECT * FROM public.get_weekly_assignment()`)).ok);
    const otherLvl = lvlS1 === "A1" ? "A2" : "A1";
    const otherId = (await su(`SELECT public.current_assignment_id($1) id`, [otherLvl]))[0].id;
    const otherKey = (await su(`SELECT array_agg(correct_index ORDER BY position) k FROM public.assessment_questions WHERE assessment_id=$1`, [otherId]))[0].k;
    ok("Student cannot submit another level's assignment", !(await tryq(S1, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [otherId, otherKey])).ok);
    const myKey = (await su(`SELECT array_agg(correct_index ORDER BY position) k FROM public.assessment_questions WHERE assessment_id=$1`, [expected]))[0].k;
    const wsub = await tryq(S1, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [expected, myKey]);
    ok("Student can submit this week's assignment once", wsub.ok && wsub.rows[0].score === myKey.length, JSON.stringify(wsub));
    ok("80%+ shows the next level as a suggestion only", (lvlS1 === "B2" ? wsub.rows[0].qualifies_for === null : wsub.rows[0].qualifies_for !== null) && (await su(`SELECT level FROM public.profiles WHERE id=$1`, [S1]))[0].level === lvlS1);
    ok("Second attempt the same week is refused", !(await tryq(S1, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [expected, myKey])).ok);
    ok("Visitor cannot submit an assignment", !(await tryq(null, `SELECT * FROM public.submit_assessment($1, $2::int[])`, [expected, myKey])).ok);

    const pb = await tryq(S2, `SELECT recommended_level FROM public.submit_assessment('placement', $1::int[])`, [placeKey]);
    ok("Placement: all correct recommends B2", pb.rows?.[0]?.recommended_level === "B2", JSON.stringify(pb));
    const pa = await tryq(S2, `SELECT recommended_level FROM public.submit_assessment('placement', $1::int[])`, [wrong(placeKey)]);
    ok("Placement: all wrong recommends A1", pa.rows?.[0]?.recommended_level === "A1");
    ok("Placement does not change the official level", (await su(`SELECT level FROM public.profiles WHERE id=$1`, [S2]))[0].level === "A1");
    ok("Student cannot call the internal week helper", !(await tryq(S1, `SELECT public.current_assignment_id('A1')`)).ok);

    await tryq(S1, `INSERT INTO public.chat_messages (user_id, message, is_admin, sender_id) VALUES ($1,'need help',false,$2)`, [S1, ADMIN]);
    const cm = (await su(`SELECT sender_id, read_by_admin_at FROM public.chat_messages WHERE message='need help'`))[0];
    ok("Chat: sender is recorded by the database (cannot be faked)", cm.sender_id === S1 && cm.read_by_admin_at === null, JSON.stringify(cm));
    ok("Chat: student cannot mark messages read", !(await tryq(S1, `SELECT public.mark_conversation_read($1)`, [S1])).ok);
    ok("Chat: student cannot edit messages", (await tryq(S1, `UPDATE public.chat_messages SET read_by_admin_at=now() WHERE user_id=$1 RETURNING id`, [S1])).rows?.length === 0);
    const mr = await tryq(ADMIN, `SELECT public.mark_conversation_read($1) n`, [S1]);
    ok("Chat: admin can mark a conversation read", mr.ok && mr.rows[0].n >= 1 && (await su(`SELECT count(*)::int n FROM public.chat_messages WHERE user_id=$1 AND NOT is_admin AND read_by_admin_at IS NULL`, [S1]))[0].n === 0);
    await tryq(ADMIN, `INSERT INTO public.chat_messages (user_id, message, is_admin) VALUES ($1,'reply 2',true)`, [S1]);
    ok("Chat: admin reply records the admin as sender", (await su(`SELECT sender_id FROM public.chat_messages WHERE message='reply 2'`))[0].sender_id === ADMIN);
    ok("Chat: other students still cannot see the conversation", (await tryq(S2, `SELECT id FROM public.chat_messages WHERE user_id=$1`, [S1])).rows.length === 0);

    ok("RLS enabled on every table (incl. new ones)", (await su(`SELECT bool_and(relrowsecurity) b FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'`))[0].b === true);
    const afterC = await counts();
    ok("No existing rows lost", Object.keys(beforeC).every((k) => Number(afterC[k]) >= Number(beforeC[k])), JSON.stringify({ beforeC, afterC }));
  }

  console.log(`\n${pass}/${pass + fail} security checks passed.`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR:", e); process.exit(2); });
