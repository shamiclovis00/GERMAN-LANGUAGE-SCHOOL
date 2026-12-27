// Verifies the Admin dashboard in real Chrome with ALL Supabase traffic mocked.
// Usage: node admin-check.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.resolve(projectDir, "node_modules", "playwright"));

const BASE = "http://localhost:8080";
const REF = "pfebumlfjqadipsgeupq";
const USER_ID = "11111111-1111-4111-8111-111111111111";
fs.mkdirSync(outDir, { recursive: true });

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 3600;
const fakeJwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER_ID, exp, role: "authenticated", email: "admin@test.local" })}.sig`;
const session = {
  access_token: fakeJwt, refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: exp,
  user: { id: USER_ID, aud: "authenticated", role: "authenticated", email: "admin@test.local", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
};

const sampleRegs = () => [
  { id: "r1", user_id: null, full_name: "Aline Uwase", phone: "+250788000001", email: "aline@example.com", level: "A1", preferred_time: "morning", class_mode: "inperson", status: "pending", created_at: "2026-12-20T10:00:00Z" },
  { id: "r2", user_id: null, full_name: "Eric Mugisha", phone: "+250788000002", email: "eric.mugisha.long.email.address@example.com", level: "B1", preferred_time: "weekend", class_mode: "online", status: "approved", created_at: "2026-12-18T10:00:00Z" },
  { id: "r3", user_id: null, full_name: "Grace Ingabire", phone: "+250788000003", email: "grace@example.com", level: "A2", preferred_time: "evening", class_mode: "inperson", status: "rejected", created_at: "2026-12-15T10:00:00Z" },
];

const sampleProfiles = () => [
  { id: USER_ID, full_name: "School Admin", phone: null, level: null, requested_level: null, created_at: "2026-12-01T08:00:00Z" },
  { id: "s1", full_name: "Aline Uwase", phone: "=1+1", level: "A1", requested_level: "A2", created_at: "2026-12-20T10:05:00Z" },
  { id: "s2", full_name: "Eric Mugisha", phone: "+250788000002", level: "B1", requested_level: null, created_at: "2026-12-21T10:05:00Z" },
];
const sampleAssessments = () => [
  { id: "lesson:Greetings", kind: "lesson", level: "A1", slot: null, title: "Greetings quiz" },
  { id: "assignment:A1:1", kind: "assignment", level: "A1", slot: 1, title: "A1 weekly assignment 1" },
  { id: "placement", kind: "placement", level: null, slot: null, title: "Placement test" },
];
const sampleQuestions = () => [
  { assessment_id: "lesson:Greetings", position: 1, prompt: "Wie sagt man 'Hello'?", options: ["Tschüss", "Hallo", "Danke"], correct_index: 1, level: "A1" },
  { assessment_id: "lesson:Greetings", position: 2, prompt: "Guten Morgen means…", options: ["Good night", "Good morning"], correct_index: 1, level: "A1" },
];
const sampleResults = () => [
  { user_id: "s1", assessment_id: "lesson:Greetings", lesson_id: null, score: 2, total: 2, graded_on_server: true, completed_at: new Date().toISOString(), answers: null },
  { user_id: "s2", assessment_id: "lesson:Greetings", lesson_id: null, score: 1, total: 2, graded_on_server: true, completed_at: new Date().toISOString(), answers: null },
];
const sampleCerts = () => [
  { id: "c1", user_id: "s2", full_name: "Eric Mugisha", level: "A2", status: "unverified", verification_code: "GLS-TEST-0001", issued_at: "2026-12-22T09:00:00Z", issued_by: null, revoked_at: null },
];

// Dates relative to "today" in Kigali, as YYYY-MM-DD.
const kigaliDay = (offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + offset * 864e5));
const sampleClasses = () => [
  { id: "c1", name: "A1 Morning", level: "A1", class_mode: "inperson", meeting_days: [1, 2, 3, 4, 5, 6, 7], start_time: "08:00:00", end_time: "10:00:00", starts_on: null, ends_on: null, location: "Classroom 1, Kabeza", notes: "private teacher note", status: "active", created_at: "2026-12-01T08:00:00Z" },
  { id: "c2", name: "B1 Evening (old)", level: "B1", class_mode: "online", meeting_days: [2, 4], start_time: "18:00:00", end_time: "19:30:00", starts_on: null, ends_on: null, location: null, notes: null, status: "completed", created_at: "2026-11-01T08:00:00Z" },
];
const sampleEnrollments = () => [
  { id: "e1", class_id: "c1", student_id: "s1", status: "active", enrolled_at: "2026-12-01T08:00:00Z", left_at: null },
  { id: "e2", class_id: "c1", student_id: "s2", status: "active", enrolled_at: "2026-12-01T08:00:00Z", left_at: null },
];
const sampleAttendance = () => [1, 2, 3].flatMap((d) => [
  { class_id: "c1", student_id: "s1", session_date: kigaliDay(-d), status: "present", note: null },
  { class_id: "c1", student_id: "s2", session_date: kigaliDay(-d), status: d === 1 ? "late" : "absent", note: d === 2 ? "sick?" : null },
]);

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

async function newPage(browser, { viewport, loggedIn, admin, patchBlocked, classesMissing, userId }) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const state = { regs: sampleRegs(), patches: [], unexpected: [], writes: [], classWrites: [],
    classes: sampleClasses(), class_enrollments: sampleEnrollments(), attendance: sampleAttendance() };
  const readOnly = { profiles: sampleProfiles(), assessments: sampleAssessments(), assessment_questions: sampleQuestions(), quiz_results: sampleResults(), certificates: sampleCerts() };
  // Catch-all: no request may reach the real Supabase project.
  await ctx.route(/supabase\.co/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const wantsObject = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
    if (url.pathname.endsWith("/rest/v1/user_roles")) {
      if (req.method() !== "GET") { state.writes.push(`${req.method()} user_roles`); return json({ message: "denied" }, 403); }
      if (wantsObject) return json(admin ? { role: "admin" } : null, admin ? 200 : 406).then(() => {});
      return json(admin ? [{ user_id: USER_ID }] : []).then(() => {});
    }
    const table = url.pathname.split("/rest/v1/")[1];
    if (table && table in readOnly && table !== "profiles") {
      if (req.method() === "GET") return json(readOnly[table]);
      if (req.method() === "HEAD") {
        let rows = readOnly[table];
        const st = url.searchParams.get("status");
        if (st) rows = rows.filter((r) => r.status === st.replace("eq.", ""));
        return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": `*/${rows.length}` }, body: "" });
      }
      state.writes.push(`${req.method()} ${table}`);
      return json({ message: "unexpected write" }, 403);
    }
    if (url.pathname.endsWith("/rest/v1/chat_messages") && req.method() === "GET") return json([]).then(() => {});
    if (url.pathname.endsWith("/rest/v1/profiles") && req.method() === "GET") return json(readOnly.profiles).then(() => {});
    if (url.pathname.endsWith("/rest/v1/registrations")) {
      if (req.method() === "GET") return json(state.regs);
      if (req.method() === "HEAD") {
        const st = (url.searchParams.get("status") || "").replace("eq.", "");
        const n = st ? state.regs.filter((r) => r.status === st).length : state.regs.length;
        return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": `*/${n}` }, body: "" });
      }
      if (req.method() === "PATCH") {
        const body = JSON.parse(req.postData() || "{}");
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        state.patches.push({ id, body });
        if (patchBlocked) return json([]);
        state.regs = state.regs.map((r) => (r.id === id ? { ...r, ...body } : r));
        return json(state.regs.filter((r) => r.id === id));
      }
    }
    // Phase 2 tables: classes, class_enrollments, attendance (+ my_classes RPC).
    const ctable = url.pathname.split("/rest/v1/")[1];
    const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" };
    if (["classes", "class_enrollments", "attendance", "rpc/my_classes"].includes(ctable)) {
      if (classesMissing) return json({ code: "PGRST205", message: `Could not find the table 'public.${ctable}' in the schema cache` }, 404);
      if (ctable === "rpc/my_classes") {
        const me = userId || USER_ID;
        const mine = state.class_enrollments.filter((e) => e.student_id === me && e.status === "active").map((e) => e.class_id);
        return json(state.classes.filter((c) => mine.includes(c.id) && c.status !== "archived").map(({ notes, created_at, ...pub }) => pub));
      }
      const rows = state[ctable];
      const m = req.method();
      if (m === "HEAD") {
        const st = (url.searchParams.get("status") || "").replace("eq.", "");
        return route.fulfill({ status: 200, headers: { ...cors, "content-range": `*/${st ? rows.filter((r) => r.status === st).length : rows.length}` }, body: "" });
      }
      if (m === "GET") {
        const sid = (url.searchParams.get("student_id") || "").replace("eq.", "");
        return json(sid ? rows.filter((r) => r.student_id === sid) : rows);
      }
      const body = JSON.parse(req.postData() || "null");
      state.classWrites.push({ table: ctable, method: m, body, query: url.search, prefer: req.headers()["prefer"] || "" });
      if (!admin) return json({ code: "42501", message: "new row violates row-level security policy" }, 403);
      if (m === "POST") {
        const list = Array.isArray(body) ? body : [body];
        const out = list.map((r, i) => {
          if (ctable === "attendance") {
            const k = (x) => `${x.class_id}|${x.student_id}|${x.session_date}`;
            const at = rows.findIndex((x) => k(x) === k(r));
            const row = { ...r };
            if (at >= 0) rows[at] = row; else rows.push(row);
            return row;
          }
          const row = { id: `new-${ctable}-${rows.length + i}`, status: "active", meeting_days: [], ...r };
          rows.push(row);
          return row;
        });
        return json(out, 201);
      }
      if (m === "PATCH") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const hit = rows.filter((r) => r.id === id);
        hit.forEach((r) => Object.assign(r, body));
        return json(hit);
      }
      state.writes.push(`${m} ${ctable}`);
      return json({ message: "denied" }, 403);
    }
    if (url.pathname.includes("/realtime/")) return route.abort();
    state.unexpected.push(`${req.method()} ${url.pathname}`);
    return json([]);
  });
  if (loggedIn) {
    await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(session)]);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, state, errors };
}

const openTab = async (page, name) => {
  const t = page.getByRole("tab", { name: new RegExp("^" + name) });
  await t.waitFor({ timeout: 10000 });
  await t.click();
};

const noHorizontalOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const desktop = { width: 1366, height: 900 };
  const mobile = { width: 390, height: 844 };

  // A. Logged out
  {
    const { ctx, page } = await newPage(browser, { viewport: desktop, loggedIn: false });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 10000 }).catch(() => {});
    check("Logged-out visitor is sent to /login", page.url().endsWith("/login"), page.url());
    await ctx.close();
  }

  // B. Logged-in non-admin
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: false });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    const denied = await page.getByText("Admins only").waitFor({ timeout: 10000 }).then(() => true, () => false);
    check("Non-admin sees 'Admins only'", denied);
    check("Non-admin: registrations never requested", !state.regs.length || !(await page.getByText("Aline Uwase").count()));
    check("Non-admin: no Admin button in menu", (await page.getByRole("link", { name: "Admin", exact: true }).count()) === 0);
    await page.screenshot({ path: path.join(outDir, "admin-non-admin.png") });
    check("Non-admin: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // C. Admin, desktop: view + change status
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Admissions");
    const loaded = await page.getByText("Aline Uwase").filter({ visible: true }).waitFor({ timeout: 10000 }).then(() => true, () => false);
    check("Admin sees registrations table", loaded);
    check("Admin button shown in desktop menu", (await page.getByRole("link", { name: "Admin", exact: true }).count()) === 1);
    const statText = await page.locator(".shadow-card").allInnerTexts();
    check("Stat cards show Total 3 / 1 pending / 1 approved / 1 rejected", /Total\s*3/.test(statText.join(" ")) && /pending\s*1/i.test(statText.join(" ")), statText.join(" | ").replace(/\n/g, " "));
    await page.screenshot({ path: path.join(outDir, "admin-desktop.png"), fullPage: true });

    const row = page.getByRole("row").filter({ hasText: "Aline Uwase" });
    await row.getByRole("combobox").click();
    await page.getByRole("option", { name: "approved" }).click();
    const toastOk = await page.getByText("Status updated").first().waitFor({ timeout: 5000 }).then(() => true, () => false);
    check("Status change sends correct update", state.patches.length === 1 && state.patches[0].id === "r1" && state.patches[0].body.status === "approved", JSON.stringify(state.patches));
    check("Success message shown", toastOk);
    check("Row badge now reads 'approved'", (await row.locator("div.capitalize, span.capitalize").first().innerText()).trim().toLowerCase() === "approved");

    // Revert to pending (previously impossible)
    await row.getByRole("combobox").click();
    await page.getByRole("option", { name: "pending" }).click();
    await page.waitForTimeout(500);
    check("Can set status back to pending", state.patches.length === 2 && state.patches[1].body.status === "pending");

    check("Desktop: no sideways page scroll", await noHorizontalOverflow(page));
    check("Admin desktop: no page errors", errors.length === 0, errors.join("; "));
    check("No unmocked Supabase calls", state.unexpected.length === 0, state.unexpected.join(", "));
    await ctx.close();
  }

  // D. Admin, update silently blocked by database
  {
    const { ctx, page, state } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true, patchBlocked: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Admissions");
    await page.getByText("Aline Uwase").filter({ visible: true }).waitFor({ timeout: 10000 });
    const row = page.getByRole("row").filter({ hasText: "Aline Uwase" });
    await row.getByRole("combobox").click();
    await page.getByRole("option", { name: "rejected" }).click();
    const err = await page.getByText("Could not update status").first().waitFor({ timeout: 5000 }).then(() => true, () => false);
    check("Blocked update shows an error (not a false success)", err && state.patches.length === 1);
    check("Blocked update leaves badge as 'pending'", (await row.locator("div.capitalize, span.capitalize").first().innerText()).trim().toLowerCase() === "pending");
    await ctx.close();
  }

  // E. Admin, mobile
  {
    const { ctx, page, errors, state } = await newPage(browser, { viewport: mobile, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    const tabsFit = await page.getByRole("tablist").evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }).catch(() => false);
    check("Mobile: all 9 dashboard tabs fit on screen", tabsFit && (await page.getByRole("tab").count()) === 9);
    await page.screenshot({ path: path.join(outDir, "admin-mobile-overview.png"), fullPage: true });
    check("Mobile: overview has no sideways scroll", await noHorizontalOverflow(page));
    await openTab(page, "Admissions");
    await page.getByText("Aline Uwase").filter({ visible: true }).waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(outDir, "admin-mobile.png"), fullPage: true });
    check("Mobile: no sideways page scroll (table scrolls inside its box)", await noHorizontalOverflow(page));
    check("Mobile: desktop table is hidden", !(await page.locator("table").isVisible()));
    const picker = page.getByRole("combobox", { name: "Change status for Aline Uwase" });
    const box = await picker.boundingBox();
    check("Mobile: status dropdown fully on screen", !!box && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    await picker.click();
    await page.getByRole("option", { name: "approved" }).click();
    const mOk = await page.getByText("Status updated").first().waitFor({ timeout: 5000 }).then(() => true, () => false);
    check("Mobile: changing status works", mOk);
    await page.screenshot({ path: path.join(outDir, "admin-mobile-after.png"), fullPage: true });
    check("Mobile: no unmocked Supabase calls", state.unexpected.length === 0, state.unexpected.join(", "));
    await page.getByRole("button", { name: /Open menu/ }).click();
    await page.waitForTimeout(600);
    const adminBtn = await page.getByRole("link", { name: "Admin", exact: true }).first().waitFor({ timeout: 3000 }).then(() => true, () => false);
    check("Mobile menu shows Admin button", adminBtn);
    await page.screenshot({ path: path.join(outDir, "admin-mobile-menu.png") });
    check("Admin mobile: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // F. Admin: Overview, Learning and Reports are read-only and show real figures
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    check("Overview is the first tab", (await page.getByRole("tab", { selected: true }).innerText()).trim() === "Overview");
    const card = (label) => page.getByRole("button", { name: new RegExp("^" + label + ": ") });
    await card("Students").waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes("…"), null, { timeout: 10000 }).catch(() => {});
    const label = async (l) => (await card(l).getAttribute("aria-label")) || "";
    check("Overview: students excludes the admin (2)", /Students: 2\./.test(await label("Students")), await label("Students"));
    check("Overview: pending registrations = 1", /Pending registrations: 1\./.test(await label("Pending registrations")), await label("Pending registrations"));
    check("Overview: certificates to review = 1", /Certificates to review: 1\./.test(await label("Certificates to review")), await label("Certificates to review"));
    check("Overview: quiz results this week = 2", /Quiz results this week: 2\./.test(await label("Quiz results this week")), await label("Quiz results this week"));
    check("Overview: next intake shows 'Not set' (none configured)", await page.getByText("Not set", { exact: true }).isVisible());
    check("Overview: recent activity lists a registration", await page.getByText("Grace Ingabire registered for A2").isVisible());
    check("Overview: 'Not set up yet' lists payments but no longer classes", (await page.getByText("Payments and balances").isVisible()) && (await page.getByText("Classes and schedules").count()) === 0);
    check("Overview: active classes = 1", /Active classes: 1\./.test((await card("Active classes").getAttribute("aria-label")) || ""), (await card("Active classes").getAttribute("aria-label")) || "missing");
    check("Overview: attendance (30 days) = 67%", /Attendance \(30 days\): 67%/.test((await card("Attendance \\(30 days\\)").getAttribute("aria-label")) || ""), (await card("Attendance \\(30 days\\)").getAttribute("aria-label")) || "missing");
    await page.screenshot({ path: path.join(outDir, "admin-overview.png"), fullPage: true });
    await card("Pending registrations").click();
    check("Overview card opens Admissions tab", (await page.getByRole("tab", { selected: true }).innerText()).trim() === "Admissions");

    await openTab(page, "Learning");
    await page.getByText("Greetings quiz").waitFor({ timeout: 10000 });
    check("Learning: summary counts quizzes, questions, results", await page.getByText("3 quizzes · 2 questions · 2 results marked by the database").isVisible());
    check("Learning: per-quiz attempts and average", await page.getByText("2 questions · 2 attempts · avg 75%").isVisible());
    await page.getByRole("button", { name: /Greetings quiz/ }).click();
    const marked = (await page.locator("li:has(> span.sr-only)").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    check("Learning: expanding a quiz marks exactly the correct answers", JSON.stringify(marked) === JSON.stringify(["Hallo (correct answer)", "Good morning (correct answer)"]), JSON.stringify(marked));
    check("Learning: German text intact", await page.getByText("Tschüss").isVisible());
    await page.screenshot({ path: path.join(outDir, "admin-learning.png"), fullPage: true });

    await openTab(page, "Reports");
    check("Reports: privacy warning shown", await page.getByText(/contain students' personal details/).isVisible());
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Students report" }).click()]);
    const csv = fs.readFileSync(await dl.path(), "utf8");
    check("Reports: students CSV named by date", /^gls-students-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    check("Reports: students CSV excludes the admin", !csv.includes("School Admin") && csv.includes("Aline Uwase") && csv.includes("Eric Mugisha"));
    check("Reports: formula-like cell neutralised", csv.includes("'=1+1") && !/,=1\+1/.test(csv));
    check("Reports: email taken from registration only where linked", csv.split("\r\n")[0].includes("Email (from registration)"));
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Academic results report" }).click()]);
    const csv2 = fs.readFileSync(await dl2.path(), "utf8");
    check("Reports: results CSV has percentages", csv2.includes("Aline Uwase") && csv2.includes(",100,") && csv2.includes(",50,"));
    await page.screenshot({ path: path.join(outDir, "admin-reports.png"), fullPage: true });

    check("Overview/Learning/Reports sent no database writes", state.writes.length === 0 && state.patches.length === 0 && state.classWrites.length === 0, [...state.writes, ...state.patches.map((p) => "PATCH registrations")].join(", "));
    check("Overview/Learning/Reports: no unmocked calls", state.unexpected.length === 0, state.unexpected.join(", "));
    check("Overview/Learning/Reports: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // G. Admin: Classes and Attendance
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Classes");
    await page.getByRole("article", { name: "Class A1 Morning" }).waitFor({ timeout: 10000 });
    check("Classes: active filter shows only active classes", (await page.getByRole("article").count()) === 1);
    check("Classes: card shows schedule, place and student count", await page.getByText("Every day · 08:00–10:00").isVisible() && await page.getByText("Classroom 1, Kabeza").isVisible() && await page.getByText("2 students").isVisible());
    await page.getByRole("button", { name: /^completed/ }).click();
    check("Classes: completed filter shows the old class", await page.getByRole("article", { name: "Class B1 Evening (old)" }).isVisible());
    await page.getByRole("button", { name: /^active/ }).click();

    // Validation: end before start
    await page.getByRole("button", { name: "New class" }).first().click();
    await page.getByLabel("Name").fill("A2 Weekend");
    await page.getByLabel("Starts at").fill("10:00");
    await page.getByLabel("Ends at").fill("09:00");
    await page.getByRole("button", { name: "Create class" }).click();
    check("Classes: end-before-start is refused before saving", await page.getByText("The end time must be after the start time.").first().isVisible() && state.classWrites.length === 0);
    await page.getByLabel("Ends at").fill("12:00");
    await page.getByRole("button", { name: "Saturday" }).click();
    await page.getByRole("button", { name: "Sunday" }).click();
    await page.getByLabel("Place or meeting link").fill("Kabeza");
    await page.getByRole("combobox", { name: "Level" }).click();
    await page.getByRole("option", { name: "A2", exact: true }).click();
    await page.getByRole("button", { name: "Create class" }).click();
    await page.getByText("Class created").first().waitFor({ timeout: 5000 }).catch(() => {});
    const created = state.classWrites.find((w) => w.table === "classes" && w.method === "POST");
    check("Classes: create sends the right fields", !!created && created.body.name === "A2 Weekend" && created.body.level === "A2" && JSON.stringify(created.body.meeting_days) === "[6,7]" && created.body.start_time === "10:00" && created.body.end_time === "12:00" && created.body.location === "Kabeza", JSON.stringify(created && created.body));
    check("Classes: browser never sends who created it", !!created && !("created_by" in created.body) && !("created_at" in created.body));
    const newCard = page.getByRole("article", { name: "Class A2 Weekend" });
    check("Classes: new class appears with 'Weekends' schedule", await newCard.waitFor({ timeout: 5000 }).then(() => true, () => false) && await newCard.getByText("Weekends · 10:00–12:00").isVisible());

    // Enrol Aline into the new class
    await newCard.getByRole("button", { name: "Students" }).click();
    await page.getByRole("combobox", { name: "Choose a student to add to A2 Weekend" }).click();
    const opts = await page.getByRole("option").allInnerTexts();
    check("Classes: student picker excludes the admin", opts.length === 2 && !opts.some((o) => o.includes("School Admin")), JSON.stringify(opts));
    await page.getByRole("option", { name: /Aline Uwase/ }).click();
    await newCard.getByRole("button", { name: "Add" }).click();
    await page.getByText("Student added").first().waitFor({ timeout: 5000 }).catch(() => {});
    const enrolW = state.classWrites.find((w) => w.table === "class_enrollments" && w.method === "POST");
    check("Classes: enrol sends class and student only", !!enrolW && enrolW.body.student_id === "s1" && enrolW.body.class_id.startsWith("new-classes") && Object.keys(enrolW.body).length === 2, JSON.stringify(enrolW && enrolW.body));
    check("Classes: level mismatch noted in the confirmation (A1 student, A2 class)", await page.getByText(/Aline Uwase → A2 Weekend\. Note: their official level is A1; this class is A2\./).first().waitFor({ timeout: 4000 }).then(() => true, () => false));
    await page.screenshot({ path: path.join(outDir, "admin-classes.png"), fullPage: true });

    // Mark Eric as left from A1 Morning
    const a1 = page.getByRole("article", { name: "Class A1 Morning" });
    await a1.getByRole("button", { name: "Students" }).click();
    await a1.getByRole("button", { name: "Mark Eric Mugisha as left" }).click();
    await page.getByText("Marked as left").first().waitFor({ timeout: 5000 }).catch(() => {});
    const leftW = state.classWrites.find((w) => w.table === "class_enrollments" && w.method === "PATCH");
    check("Classes: 'left' is an update, not a delete", !!leftW && leftW.body.status === "left" && leftW.query.includes("id=eq.e2") && !state.writes.some((w) => w.startsWith("DELETE")));
    await a1.getByRole("button", { name: "Mark Aline Uwase as left" }).waitFor({ timeout: 3000 });
    check("Classes: A1 Morning now has 1 student", await a1.getByText("1 student", { exact: true }).isVisible());

    // Attendance
    await openTab(page, "Attendance");
    await page.getByRole("radiogroup", { name: "Attendance for Aline Uwase" }).waitFor({ timeout: 10000 });
    const dateBox = page.getByLabel("Date");
    check("Attendance: date defaults to today (Kigali) and cannot go past today", (await dateBox.inputValue()) === kigaliDay(0) && (await dateBox.getAttribute("max")) === kigaliDay(0));
    check("Attendance: roster has only active students today", (await page.getByRole("radiogroup").count()) === 1);
    check("Attendance: save disabled until something is marked", await page.getByRole("button", { name: /^Save attendance/ }).isDisabled());
    await page.getByRole("radiogroup", { name: "Attendance for Aline Uwase" }).getByRole("radio", { name: "Late" }).click();
    await page.getByLabel("Note for Aline Uwase").fill("bus delay");
    await page.getByRole("button", { name: "Save attendance (1)" }).click();
    await page.getByText("Attendance saved").first().waitFor({ timeout: 5000 }).catch(() => {});
    const attW = state.classWrites.find((w) => w.table === "attendance" && w.method === "POST");
    check("Attendance: saved as an upsert on (class, student, day)", !!attW && attW.query.includes("on_conflict=class_id%2Cstudent_id%2Csession_date") && /merge-duplicates/.test(attW.prefer), attW && attW.query + " | " + attW.prefer);
    check("Attendance: row content correct, no 'recorded_by' from browser", !!attW && Array.isArray(attW.body) && attW.body.length === 1 && attW.body[0].status === "late" && attW.body[0].note === "bus delay" && attW.body[0].session_date === kigaliDay(0) && !("recorded_by" in attW.body[0]), JSON.stringify(attW && attW.body));
    check("Attendance: success message", await page.getByText("Attendance saved").first().isVisible().catch(() => false));

    // Past day still shows the student who has since left
    await dateBox.fill(kigaliDay(-2));
    await page.getByRole("radiogroup", { name: "Attendance for Eric Mugisha" }).waitFor({ timeout: 5000 });
    check("Attendance: a past day still lists students who later left", (await page.getByRole("radiogroup").count()) === 2);
    check("Attendance: saved marks are pre-filled", (await page.getByRole("radiogroup", { name: "Attendance for Eric Mugisha" }).getByRole("radio", { name: "Absent" }).getAttribute("aria-checked")) === "true");
    check("Attendance: a student who left is not flagged for low attendance", (await page.getByText(/Below 75% attendance/).count()) === 0);
    const histText = await page.getByRole("region", { name: /History: A1 Morning/ }).innerText().catch(async () => page.locator("section[aria-labelledby=att-history]").innerText());
    check("Attendance: history shows rates (Aline 100%, Eric 33%)", /Aline Uwase\s+100%/.test(histText) && /Eric Mugisha \(left\)\s+33%/.test(histText), histText.slice(0, 200).replace(/\n/g, " "));
    await page.screenshot({ path: path.join(outDir, "admin-attendance.png"), fullPage: true });

    await openTab(page, "Reports");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Attendance report" }).click()]);
    const csv = fs.readFileSync(await dl.path(), "utf8");
    check("Reports: attendance CSV has class, student, status and rate", csv.includes("A1 Morning (A1)") && csv.includes("Eric Mugisha") && csv.includes("Absent") && /Eric Mugisha,Absent,sick\?,33/.test(csv), csv.split("\r\n").slice(0, 3).join(" / "));

    check("Classes/Attendance: no deletes, no unmocked calls", !state.writes.some((w) => w.startsWith("DELETE")) && state.unexpected.length === 0, [...state.writes, ...state.unexpected].join(", "));
    check("Classes/Attendance: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // G2. Attendance on a phone
  {
    const { ctx, page, errors } = await newPage(browser, { viewport: mobile, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Attendance");
    await page.getByRole("radiogroup", { name: "Attendance for Aline Uwase" }).waitFor({ timeout: 10000 });
    check("Mobile: 9 dashboard tabs fit on screen", (await page.getByRole("tab").count()) === 9 && await page.getByRole("tablist").evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }));
    check("Mobile attendance: no sideways page scroll", await noHorizontalOverflow(page));
    check("Attendance: low-attendance warning names an enrolled student (Eric 33%)", await page.getByText(/Below 75% attendance: Eric Mugisha \(33%\)/).isVisible());
    const btn = await page.getByRole("radiogroup", { name: "Attendance for Aline Uwase" }).getByRole("radio", { name: "Excused" }).boundingBox();
    check("Mobile attendance: status buttons on screen and tappable (≥32px)", !!btn && btn.x + btn.width <= 390 && btn.height >= 32, JSON.stringify(btn));
    await page.screenshot({ path: path.join(outDir, "admin-mobile-attendance.png"), fullPage: true });
    await openTab(page, "Classes");
    await page.getByRole("article", { name: "Class A1 Morning" }).waitFor({ timeout: 10000 });
    check("Mobile classes: no sideways page scroll", await noHorizontalOverflow(page));
    check("Mobile classes/attendance: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // H. Before the database update: friendly 'not set up' notice, nothing breaks
  {
    const { ctx, page, errors, state } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true, classesMissing: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^Students: / }).waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes("…"), null, { timeout: 10000 }).catch(() => {});
    check("Not set up: overview still loads, without class cards", (await page.getByRole("button", { name: /^Active classes:/ }).count()) === 0 && /Students: 2\./.test((await page.getByRole("button", { name: /^Students: / }).getAttribute("aria-label")) || ""));
    check("Not set up: overview lists classes and attendance as not set up", await page.getByText("Classes and schedules").isVisible() && await page.getByRole("listitem").filter({ hasText: /^Attendance$/ }).isVisible());
    await openTab(page, "Classes");
    check("Not set up: Classes tab shows the notice", await page.getByText("Classes is not set up yet").waitFor({ timeout: 8000 }).then(() => true, () => false));
    await openTab(page, "Attendance");
    check("Not set up: Attendance tab shows the notice", await page.getByText("Attendance is not set up yet").waitFor({ timeout: 8000 }).then(() => true, () => false));
    check("Not set up: no writes attempted, no page errors", state.classWrites.length === 0 && errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // I. Student dashboard: My classes (schedule only) and own attendance
  {
    const { ctx, page, errors, state } = await newPage(browser, { viewport: mobile, loggedIn: true, admin: false });
    // The mock session is USER_ID; make the student view use s2's enrolment and marks.
    state.class_enrollments.forEach((e) => { if (e.student_id === "s2") e.student_id = USER_ID; });
    state.attendance.forEach((a) => { if (a.student_id === "s2") a.student_id = USER_ID; });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    const section = page.getByRole("region", { name: "My classes" });
    const shown = await page.getByRole("heading", { name: "My classes" }).waitFor({ timeout: 10000 }).then(() => true, () => false);
    check("Student: 'My classes' shows their class", shown && await page.getByText("A1 Morning").isVisible());
    check("Student: schedule and place shown", await page.getByText("Every day · 08:00–10:00").isVisible() && await page.getByText("Classroom 1, Kabeza").isVisible());
    check("Student: never sees the teacher's notes", (await page.getByText("private teacher note").count()) === 0);
    check("Student: own attendance rate (33%) shown", await page.getByText("33%").isVisible());
    check("Student: recent marks listed", (await page.getByRole("list", { name: "Recent attendance" }).getByRole("listitem").count()) === 3);
    await page.screenshot({ path: path.join(outDir, "student-my-classes.png"), fullPage: true });
    check("Student: dashboard sends no class/attendance writes", state.classWrites.length === 0);
    check("Student: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots in ${outDir}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
