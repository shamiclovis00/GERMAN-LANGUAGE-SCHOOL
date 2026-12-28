// Browser checks for levels/certificates screens, ALL Supabase traffic mocked.
// Usage: node features-check.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.resolve(projectDir, "node_modules", "playwright"));
const BASE = "http://localhost:8080";
const REF = "pfebumlfjqadipsgeupq";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const S1 = "bbbbbbbb-0000-4000-8000-000000000001";
const S2 = "bbbbbbbb-0000-4000-8000-000000000002";
fs.mkdirSync(outDir, { recursive: true });
const BANK = JSON.parse(fs.readFileSync(path.join(projectDir, "supabase", "seed", "assessments.json"), "utf8"));
const ALL = [...BANK.lessons.map((a) => ({ ...a, kind: "lesson" })), ...BANK.assignments.map((a) => ({ ...a, kind: "assignment" })), { ...BANK.placement, kind: "placement" }];
const byId = (id) => ALL.find((a) => a.id === id);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessionFor = (id, email) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: id, exp, role: "authenticated", email })}.sig`, refresh_token: "f", token_type: "bearer", expires_in: 3600, expires_at: exp,
    user: { id, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
};

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? "  — " + detail : ""}`); };

function freshDb() {
  return {
    profiles: [
      { id: ADMIN, full_name: "Admin User", phone: "", level: "A1", requested_level: null, created_at: "2026-01-01", level_updated_by: null, level_updated_at: null },
      { id: S1, full_name: "Aline Uwase", phone: "+250788000001", level: "A1", requested_level: "A2", created_at: "2026-01-01", level_updated_by: null, level_updated_at: null },
      { id: S2, full_name: "Eric Mugisha", phone: "+250788000002", level: "B1", requested_level: null, created_at: "2026-01-01", level_updated_by: null, level_updated_at: null },
    ],
    quiz: [
      { id: "q1", user_id: S1, lesson_id: "A1-week-1", score: 9, total: 10, completed_at: "2026-12-01", graded_on_server: true, assessment_id: "assignment:A1:0" },
      { id: "q2", user_id: S2, lesson_id: "B1-week-1", score: 5, total: 10, completed_at: "2026-12-01", graded_on_server: true, assessment_id: "assignment:B1:0" },
      { id: "q3", user_id: S1, lesson_id: "Old quiz", score: 10, total: 10, completed_at: "2026-06-01", graded_on_server: false, assessment_id: null },
    ],
    registrations: [
      { id: "r1", user_id: S1, full_name: "Aline Uwase", email: "aline@test", phone: "+250788000001", level: "A2", preferred_time: "Morning", class_mode: "online", message: null, status: "approved", created_at: "2026-12-01T10:00:00Z", status_changed_by: ADMIN, status_changed_at: "2026-12-02T10:00:00Z" },
      { id: "r2", user_id: null, full_name: "Jean Bosco", email: "jean@test", phone: "+250788000003", level: "A1", preferred_time: "Evening", class_mode: "in-person", message: null, status: "pending", created_at: "2026-12-03T10:00:00Z", status_changed_by: null, status_changed_at: null },
    ],
    chat: [
      { id: "m1", user_id: S1, message: "Hallo, when does A2 start?", is_admin: false, created_at: "2026-12-20T09:00:00Z", read_by_admin_at: null, sender_id: S1 },
      { id: "m2", user_id: S2, message: "Thanks!", is_admin: false, created_at: "2026-12-19T09:00:00Z", read_by_admin_at: "2026-12-19T10:00:00Z", sender_id: S2 },
    ],
    certs: [
      { id: "c-legacy", user_id: S2, level: "B2", full_name: "Eric Mugisha", issued_at: "2026-05-01", status: "unverified", issued_by: null, revoked_at: null, verification_code: "GLS-2026-AAAAAAAAAA" },
      { id: "c-issued", user_id: S1, level: "A1", full_name: "Aline Uwase", issued_at: "2026-11-01", status: "issued", issued_by: ADMIN, revoked_at: null, verification_code: "GLS-2026-1234ABCDEF" },
    ],
    calls: [], unexpected: [],
  };
}

async function open(browser, { viewport, who, db }) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500, acceptDownloads: true });
  await ctx.route(/supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    const single = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
    const eq = (k) => (url.searchParams.get(k) || "").replace(/^eq\./, "");
    const p = url.pathname;
    db.calls.push({ method, p, body, q: url.search });
    if (p.endsWith("/registrations") && method === "GET") {
      let rows = who === ADMIN ? db.registrations : db.registrations.filter((r) => r.user_id === who);
      if (eq("user_id")) rows = rows.filter((r) => r.user_id === eq("user_id"));
      return json(rows);
    }
    if (p.endsWith("/chat_messages")) {
      if (method === "GET") return json(who === ADMIN ? db.chat : db.chat.filter((m) => m.user_id === who));
      if (method === "POST") {
        if (who !== ADMIN && body.is_admin) return json({ message: "denied" }, 403);
        const row = { id: `m${db.chat.length + 1}`, ...body, created_at: new Date().toISOString(), sender_id: who, read_by_admin_at: body.is_admin ? new Date().toISOString() : null };
        db.chat.push(row);
        return json(single ? row : [row], 201);
      }
    }
    if (p.endsWith("/rpc/mark_conversation_read")) {
      if (who !== ADMIN) return json({ message: "Only administrators can do this" }, 403);
      let n = 0; for (const m of db.chat) if (m.user_id === body._student && !m.is_admin && !m.read_by_admin_at) { m.read_by_admin_at = new Date().toISOString(); n++; }
      return json(n);
    }
    if (p.endsWith("/rpc/get_assessment")) {
      const a = byId(body._assessment);
      if (!a || a.kind === "assignment") return json([]);
      return json(a.questions.map((q, i) => ({ q_position: i, prompt: q.question, options: q.options, level: q.level ?? a.level })));
    }
    if (p.endsWith("/rpc/get_weekly_assignment")) {
      if (!who) return json({ message: "Sign in to see your assignment" }, 401);
      const lvl = db.profiles.find((x) => x.id === who)?.level ?? "A1";
      const a = ALL.find((x) => x.kind === "assignment" && x.level === lvl);
      if (!a) return json([]);
      const wk = `${lvl}-week-1`;
      return json([{ assessment_id: a.id, title: a.title, level: lvl, week_key: wk, expires_at: new Date(Date.now() + 3 * 864e5).toISOString(), already_done: db.quiz.some((r) => r.user_id === who && r.lesson_id === wk && r.graded_on_server && r.id.startsWith("srv")), questions: a.questions.map((q, i) => ({ position: i, prompt: q.question, options: q.options })) }]);
    }
    if (p.endsWith("/rpc/submit_assessment")) {
      const a = byId(body._assessment);
      const key = a.questions.map((q) => q.correct);
      if (body._answers.length !== key.length) return json({ message: `Expected ${key.length} answers` }, 400);
      const score = key.filter((k, i) => body._answers[i] === k).length, n = key.length;
      const rec = a.kind === "placement" ? (score * 4 <= n ? "A1" : score * 2 <= n ? "A2" : score * 4 <= n * 3 ? "B1" : "B2") : null;
      const lvls = ["A1", "A2", "B1", "B2"];
      const nxt = a.kind === "assignment" && score * 100 >= n * 80 ? lvls[lvls.indexOf(a.level) + 1] ?? null : null;
      if (who) db.quiz.push({ id: `srv${db.quiz.length}`, user_id: who, lesson_id: a.kind === "assignment" ? `${a.level}-week-1` : a.title, score, total: n, graded_on_server: true, assessment_id: a.id, completed_at: new Date().toISOString() });
      return json([{ score, total: n, correct: key, recommended_level: rec, qualifies_for: nxt }]);
    }
    // Phase 2 tables not created in this scenario (as before the database update): PostgREST says so.
    if (/\/rest\/v1\/(classes|class_enrollments|attendance|intakes|lessons|rpc\/my_classes|rpc\/open_intakes)$/.test(p)) return json({ code: "PGRST205", message: "Could not find the table in the schema cache" }, 404);
    // Count-only requests (Overview cards): answer with a count header like PostgREST, never data.
    if (method === "HEAD" && p.includes("/rest/v1/")) return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": "*/0" }, body: "" });
    if (p.endsWith("/user_roles")) {
      if (method !== "GET") { db.unexpected.push(`${method} user_roles`); return json({ message: "denied" }, 403); }
      // maybeSingle() asks for one object; a plain select gets a list, as from the real database.
      if ((req.headers()["accept"] || "").includes("vnd.pgrst.object")) return who === ADMIN ? json({ role: "admin" }) : json(null, 406);
      return json(who === ADMIN ? [{ user_id: ADMIN }] : []);
    }
    if (p.endsWith("/profiles")) {
      if (method === "GET") { let rows = db.profiles; const idf = url.searchParams.get("id") || ""; if (idf.startsWith("in.(")) { const ids = idf.slice(4, -1).split(","); rows = rows.filter((r) => ids.includes(r.id)); } else if (eq("id")) rows = rows.filter((r) => r.id === eq("id")); return json(single ? rows[0] ?? null : rows); }
      if (method === "PATCH") {
        const id = eq("id");
        if (who !== ADMIN && "level" in body) return json({ message: "Only administrators can change the official level" }, 403);
        db.profiles = db.profiles.map((r) => (r.id === id ? { ...r, ...body, ...("level" in body ? { level_updated_by: who } : {}) } : r));
        return json(db.profiles.filter((r) => r.id === id));
      }
    }
    if (p.endsWith("/quiz_results")) {
      if (method === "GET") { let rows = db.quiz; if (eq("user_id")) rows = rows.filter((r) => r.user_id === eq("user_id")); if (eq("lesson_id")) rows = rows.filter((r) => r.lesson_id === eq("lesson_id")); return json(rows); }
      if (method === "POST") { db.unexpected.push("POST quiz_results"); return json({ message: "denied" }, 403); }
    }
    if (p.endsWith("/certificates")) {
      if (method === "GET") {
        let rows = who === ADMIN ? db.certs : db.certs.filter((c) => c.user_id === who && c.status === "issued");
        if (eq("user_id")) rows = rows.filter((r) => r.user_id === eq("user_id"));
        if (eq("status")) rows = rows.filter((r) => r.status === eq("status"));
        return json(rows);
      }
      db.unexpected.push(`${method} certificates`);
      return json({ message: "denied" }, 403);
    }
    if (p.endsWith("/rpc/issue_certificate")) {
      if (who !== ADMIN) return json({ message: "Only administrators can issue certificates" }, 403);
      const prof = db.profiles.find((x) => x.id === body._student);
      const level = body._level ?? prof.level;
      let row = db.certs.find((c) => c.user_id === body._student && c.level === level);
      const code = row && row.status === "issued" ? row.verification_code : `GLS-2026-${Math.random().toString(16).slice(2, 12).toUpperCase().padEnd(10, "0")}`;
      if (row) Object.assign(row, { status: "issued", issued_by: ADMIN, verification_code: code, full_name: prof.full_name });
      else { row = { id: `c-${db.certs.length}`, user_id: body._student, level, full_name: prof.full_name, issued_at: new Date().toISOString(), status: "issued", issued_by: ADMIN, revoked_at: null, verification_code: code }; db.certs.push(row); }
      return json(row);
    }
    if (p.endsWith("/rpc/revoke_certificate")) {
      const row = db.certs.find((c) => c.id === body._certificate); row.status = "revoked"; return json(row);
    }
    if (p.endsWith("/rpc/verify_certificate")) {
      const c = db.certs.find((x) => x.verification_code === String(body._code).trim().toUpperCase());
      return json(c ? [{ full_name: c.status === "unverified" ? null : c.full_name, level: c.level, issued_at: c.issued_at, status: c.status }] : []);
    }
    if (p.includes("/realtime/")) return route.abort();
    db.unexpected.push(`${method} ${p}`);
    return json([]);
  });
  if (who) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(sessionFor(who, who === ADMIN ? "admin@test" : "s@test"))]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
}

const vis = (loc) => loc.filter({ visible: true }).first();
const toast = (page, text) => page.getByText(text).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const desktop = { width: 1366, height: 900 }, mobile = { width: 390, height: 844 };

  // ── Admin: Students tab ──
  for (const viewport of [desktop, mobile]) {
    const tag = viewport === desktop ? "desktop" : "mobile";
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport, who: ADMIN, db });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Students" }).click();
    await vis(page.getByText("Aline Uwase")).waitFor({ timeout: 10000 });
    check(`[${tag}] Students tab lists students with avg score`, await vis(page.getByText("90% (1)")).isVisible());
    await vis(page.getByRole("button", { name: "Approve A2" })).click();
    check(`[${tag}] Approving requested level sends level update`, await toast(page, "Level updated") && db.calls.some((c) => c.method === "PATCH" && c.p.endsWith("/profiles") && c.body.level === "A2"));
    await vis(page.getByRole("combobox", { name: "Official level for Eric Mugisha" })).click();
    await page.getByRole("option", { name: "B2" }).click();
    check(`[${tag}] Admin can change official level`, await toast(page, "Eric Mugisha is now B2"));
    await vis(page.getByRole("button", { name: "Issue A2" })).click();
    const issued = await toast(page, "Certificate issued");
    const call = db.calls.find((c) => c.p.endsWith("/rpc/issue_certificate"));
    check(`[${tag}] Issue certificate calls the admin function with student + official level`, issued && call?.body._student === S1 && call.body._level === "A2", JSON.stringify(call));
    check(`[${tag}] Issue button then shows 'A2 issued'`, await vis(page.getByRole("button", { name: "A2 issued" })).isDisabled());
    if (tag === "mobile") check("[mobile] Students tab: no sideways scroll", await noOverflow(page));
    await page.screenshot({ path: path.join(outDir, `admin-students-${tag}.png`), fullPage: true });

    // Certificates tab
    await page.getByRole("tab", { name: "Certificates" }).click();
    check(`[${tag}] Unverified-certificates warning shown`, await vis(page.getByText("created by students under the old system")).isVisible().catch(() => false) || await page.getByText("created by students under the old system").first().waitFor({ timeout: 4000 }).then(() => true, () => false));
    await vis(page.getByRole("button", { name: "Approve & issue" })).click();
    check(`[${tag}] 'Approve & issue' re-issues the legacy certificate`, await toast(page, "Eric Mugisha · B2") && db.certs.find((c) => c.id === "c-legacy").status === "issued");
    await vis(page.getByRole("row").filter({ hasText: "GLS-2026-1234ABCDEF" }).getByRole("button", { name: "Revoke" }).or(page.locator("li").filter({ hasText: "GLS-2026-1234ABCDEF" }).getByRole("button", { name: "Revoke" }))).click();
    check(`[${tag}] Revoke works`, await toast(page, "Certificate revoked") && db.certs.find((c) => c.id === "c-issued").status === "revoked");
    await page.waitForTimeout(800);
    { const b = vis(page.getByRole('button', { name: 'Re-issue' })); const st = await b.evaluate(e => ({ disabled: e.disabled, bg: getComputedStyle(e).backgroundColor })); check(`[${tag}] Re-issue button enabled and gold after settling`, !st.disabled && /^rgba?\(2[0-9]{2}, 1[5-9][0-9], [0-9]{1,2}(, 0?\.\d+)?\)$/.test(st.bg), JSON.stringify(st)); }
    if (tag === "mobile") check("[mobile] Certificates tab: no sideways scroll", await noOverflow(page));
    await page.screenshot({ path: path.join(outDir, `admin-certificates-${tag}.png`), fullPage: true });
    check(`[${tag}] Admin pages: no JS errors / no direct certificate writes`, errors.length === 0 && db.unexpected.length === 0, errors.concat(db.unexpected).join("; "));
    await ctx.close();
  }

  // ── Student dashboard ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: desktop, who: S1, db });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.getByText("Official Level").waitFor({ timeout: 10000 });
    check("Student sees official level and pending request", await page.getByText("Requested: A2 · awaiting teacher review").waitFor({ timeout: 8000 }).then(() => true, () => false));
    check("Student sees issued certificate with its number", await page.getByText("No. GLS-2026-1234ABCDEF", { exact: false }).waitFor({ timeout: 8000 }).then(() => true, () => false));
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.getByRole("button", { name: "PNG" }).click()]);
    const file = path.join(outDir, dl.suggestedFilename());
    await dl.saveAs(file);
    check("PNG certificate downloads", dl.suggestedFilename().endsWith(".png") && fs.statSync(file).size > 20000, `${dl.suggestedFilename()} ${fs.statSync(file).size}B`);
    check("Student dashboard never writes certificates", !db.calls.some((c) => c.p.endsWith("/certificates") && c.method !== "GET"));
    await page.screenshot({ path: path.join(outDir, "student-dashboard.png"), fullPage: true });
    check("Sign Out button text is visible", await page.getByRole("button", { name: "Sign Out" }).evaluate(e => getComputedStyle(e).backgroundColor === "rgba(0, 0, 0, 0)"));
    check("Student dashboard: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Placement test saves only requested_level ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: desktop, who: S2, db });
    await page.goto(`${BASE}/placement-test`, { waitUntil: "domcontentloaded" });
    await page.getByText("Question 1 of 20").waitFor({ timeout: 10000 });
    for (let i = 0; i < 20; i++) {
      await page.getByRole("radio", { name: /^A\s/ }).click();
      const next = page.getByRole("button", { name: /Next Question|See My Results/ });
      const label = await next.innerText();
      await next.click();
      if (label.includes("See My Results")) break;
    }
    check("Placement result shows the server's recommendation", await page.getByText("Your recommended level is").waitFor({ timeout: 5000 }).then(() => true, () => false));
    const sub = db.calls.find((c) => c.p.endsWith("/rpc/submit_assessment"));
    check("Placement test is graded by the server (20 answers sent)", !!sub && sub.body._assessment === "placement" && sub.body._answers.length === 20, String(JSON.stringify(sub?.body)));
    check("Answer review appears only after submitting", await page.getByText("Review answers").isVisible());
    const saved = await toast(page, "saved as your requested level");
    if (!saved) { await page.screenshot({ path: path.join(outDir, "placement-debug.png") }); console.log("debug url", page.url(), "calls", JSON.stringify(db.calls.map(c=>c.method+" "+c.p))); }
    const patch = db.calls.find((c) => c.method === "PATCH" && c.p.endsWith("/profiles"));
    check("Placement test saves requested_level, never the official level", saved && patch && "requested_level" in patch.body && !("level" in patch.body), JSON.stringify(patch?.body));
    check("Placement test: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Public verify page ──
  for (const viewport of [desktop, mobile]) {
    const tag = viewport === desktop ? "desktop" : "mobile";
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport, who: null, db });
    await page.goto(`${BASE}/verify?code=gls-2026-1234abcdef`, { waitUntil: "domcontentloaded" });
    check(`[${tag}] Valid number shows 'Valid certificate' with name`, await page.getByText("Valid certificate").waitFor({ timeout: 8000 }).then(() => true, () => false) && await page.getByText("Aline Uwase").isVisible());
    await page.screenshot({ path: path.join(outDir, `verify-${tag}.png`), fullPage: true });
    await page.getByLabel("Certificate number").fill("GLS-2026-AAAAAAAAAA");
    await page.getByRole("button", { name: /Verify/ }).click();
    check(`[${tag}] Old unapproved certificate shows 'Not officially issued', no name`, await page.getByText("Not officially issued").waitFor({ timeout: 5000 }).then(() => true, () => false) && !(await page.getByText("Eric Mugisha").count()));
    await page.getByLabel("Certificate number").fill("GLS-2026-0000000000");
    await page.getByRole("button", { name: /Verify/ }).click();
    check(`[${tag}] Unknown number shows 'No certificate found'`, await page.getByText("No certificate found").waitFor({ timeout: 5000 }).then(() => true, () => false));
    check(`[${tag}] Verify page states certificates are internal (not Goethe/ÖSD)`, await page.getByText(/not a Goethe-Institut, ÖSD or telc/).isVisible());
    if (tag === "mobile") check("[mobile] Verify page: no sideways scroll", await noOverflow(page));
    check(`[${tag}] Verify page: no JS errors`, errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Lessons: guest takes a quiz, graded by the server, nothing saved ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: mobile, who: null, db });
    await page.goto(`${BASE}/lessons`, { waitUntil: "domcontentloaded" });
    const lesson = BANK.lessons[0];
    await page.getByRole("button", { name: new RegExp(lesson.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click();
    await page.getByText("Quiz: Question 1/").waitFor({ timeout: 8000 });
    for (let i = 0; i < lesson.questions.length; i++) {
      await page.getByRole("radio").nth(lesson.questions[i].correct).click();
      const btn = page.getByRole("button", { name: /Next Question|See Results/ });
      const label = await btn.innerText();
      await btn.click();
      if (label.includes("See Results")) break;
    }
    check("Lesson quiz: perfect answers scored by server", await page.getByText(`${lesson.questions.length}/${lesson.questions.length} (100%)`).waitFor({ timeout: 5000 }).then(() => true, () => false));
    check("Lesson quiz: browser never writes quiz_results", !db.unexpected.includes("POST quiz_results") && !db.calls.some((c) => c.p.endsWith("/quiz_results") && c.method !== "GET"));
    check("[mobile] Lessons: no sideways scroll", await noOverflow(page));
    check("Lessons: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Weekly assignment: one attempt, suggestion only ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: desktop, who: S1, db });
    await page.goto(`${BASE}/assignments`, { waitUntil: "domcontentloaded" });
    const a = BANK.assignments.find((x) => x.level === "A1");
    await page.getByText(a.title).waitFor({ timeout: 8000 });
    for (let i = 0; i < a.questions.length; i++) {
      await page.getByRole("radio").nth(a.questions[i].correct).click();
      const btn = page.getByRole("button", { name: /Next Question|Submit Assignment/ });
      const label = await btn.innerText();
      await btn.click();
      if (label.includes("Submit")) break;
    }
    check("Assignment: 80%+ suggests next level, teacher decides", await page.getByText(/You may be ready for A2\. Your teacher will review/).waitFor({ timeout: 5000 }).then(() => true, () => false));
    check("Assignment: official level not changed by the browser", !db.calls.some((c) => c.p.endsWith("/profiles") && c.method === "PATCH"));
    await page.reload({ waitUntil: "domcontentloaded" });
    check("Assignment: second visit shows 'already completed'", await page.getByText("You've already completed this week's assignment", { exact: false }).waitFor({ timeout: 8000 }).then(() => true, () => false));
    check("Assignment: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Student dashboard: registrations + unverified old results ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: mobile, who: S1, db });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    check("Dashboard lists my registration with status", await page.getByText("My course registrations").waitFor({ timeout: 8000 }).then(() => true, () => false) && await page.getByText("approved", { exact: true }).isVisible());
    check("Dashboard marks old browser-scored results as not verified", await page.getByText("(older result, not verified)").isVisible());
    check("[mobile] Dashboard: no sideways scroll", await noOverflow(page));
    check("Dashboard: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Admin: registrations search/filter/audit and live chat ──
  for (const viewport of [desktop, mobile]) {
    const tag = viewport === desktop ? "desktop" : "mobile";
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport, who: ADMIN, db });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Admissions" }).click();
    await vis(page.getByText("Jean Bosco")).waitFor({ timeout: 10000 });
    check(`[${tag}] Registration shows who changed status`, await vis(page.getByText(/by Admin User/)).waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.getByLabel("Search registrations").fill("jean");
    check(`[${tag}] Search filters registrations`, (await page.getByText("Aline Uwase").filter({ visible: true }).count()) === 0 && await vis(page.getByText("Jean Bosco")).isVisible());
    await page.getByLabel("Search registrations").fill("");
    await page.getByLabel("Filter by status").click();
    await page.getByRole("option", { name: "approved" }).click();
    check(`[${tag}] Status filter works`, (await page.getByText("Jean Bosco").filter({ visible: true }).count()) === 0 && await vis(page.getByText("Aline Uwase")).isVisible());

    const chatTab = page.getByRole("tab", { name: /^Messages/ });
    check(`[${tag}] Chat tab shows unread count`, /1/.test(await chatTab.innerText()));
    await chatTab.click();
    await vis(page.getByRole("button", { name: /Aline Uwase/ })).click();
    check(`[${tag}] Opening a conversation shows messages`, await vis(page.getByText("Hallo, when does A2 start?")).isVisible());
    await page.waitForTimeout(300);
    check(`[${tag}] Opening marks it read (server call)`, db.calls.some((c) => c.p.endsWith("/rpc/mark_conversation_read") && c.body._student === S1));
    await page.getByLabel("Reply", { exact: true }).fill("Im Januar!");
    await page.getByRole("button", { name: "Send reply" }).click();
    check(`[${tag}] Admin reply is sent as admin to that student`, await vis(page.getByText("Im Januar!")).waitFor({ timeout: 5000 }).then(() => true, () => false) && db.chat.some((m) => m.message === "Im Januar!" && m.is_admin && m.user_id === S1));
    await page.screenshot({ path: path.join(outDir, `admin-chat-${tag}.png`), fullPage: true });
    if (tag === "mobile") check("[mobile] Admin chat: no sideways scroll", await noOverflow(page));
    check(`[${tag}] Admin chat: no JS errors`, errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Student live chat: sends own message, failures are shown ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: mobile, who: S2, db });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Live chat" }).click();
    await page.getByLabel("Message", { exact: true }).fill("Guten Tag");
    await page.getByRole("button", { name: "Send message" }).click();
    check("Student chat: message saved as student (is_admin=false)", await page.getByText("Guten Tag").waitFor({ timeout: 5000 }).then(() => true, () => false) && db.chat.some((m) => m.message === "Guten Tag" && m.user_id === S2 && !m.is_admin));
    check("Student chat: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Registration form refuses incomplete submissions ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: mobile, who: null, db });
    await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
    await page.getByPlaceholder(/Full Name/i).fill("Test Visitor");
    await page.getByPlaceholder(/Phone/i).fill("+250788000009");
    await page.getByPlaceholder(/Email/i).fill("visitor@test");
    await page.getByRole("button", { name: /Submit Registration/ }).click();
    await page.waitForTimeout(800);
    check("Registration without level/schedule/mode is not saved", !db.calls.some((c) => c.p.endsWith("/registrations") && c.method === "POST"));
    check("Registration form: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // ── Password reset ──
  {
    const db = freshDb();
    const { ctx, page, errors } = await open(browser, { viewport: mobile, who: null, db });
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email address").fill("s@test");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page.waitForTimeout(800);
    const rec = db.calls.find((c) => c.p.endsWith("/auth/v1/recover"));
    check("Forgot password calls Supabase recover with /reset-password redirect", !!rec && /redirect_to=.*reset-password/.test(decodeURIComponent(rec.q)), rec ? rec.q : "no call");
    await page.goto(`${BASE}/reset-password`, { waitUntil: "domcontentloaded" });
    check("Reset page without a valid link says so", await page.getByText("invalid or has expired").waitFor({ timeout: 6000 }).then(() => true, () => false));
    check("Password reset: no JS errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
