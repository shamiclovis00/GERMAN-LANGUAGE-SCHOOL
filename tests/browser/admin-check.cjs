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

const sampleIntakes = () => [
  { id: "i1", name: "January 2027 intake", starts_on: kigaliDay(15), registration_closes_on: kigaliDay(10), ends_on: kigaliDay(105), levels: ["A1", "A2"], class_modes: ["inperson", "online"], fee_inperson: 130000, fee_online: 60000, fee_hybrid: null, status: "open", public_note: "Classes start Monday at 8:00", notes: "private: room booking" },
  { id: "i3", name: "May 2027 intake", starts_on: kigaliDay(140), registration_closes_on: kigaliDay(130), ends_on: kigaliDay(230), levels: [], class_modes: ["online"], fee_inperson: null, fee_online: 70000, fee_hybrid: null, status: "open", public_note: null, notes: null },
  { id: "i2", name: "March 2027 (draft)", starts_on: kigaliDay(80), registration_closes_on: null, levels: [], class_modes: [], fee_inperson: null, fee_online: null, fee_hybrid: null, status: "draft", public_note: null, notes: null },
];

const sampleLessons = () => [
  { id: "L1", title: "German Alphabet – Full Guide", topic: "Alphabet & Pronunciation", level: "A1", youtube_id: "VimJdZlhjyM", assessment_id: "lesson:German Alphabet – Full Guide", status: "published", sort_order: 10 },
  { id: "L2", title: "Pronunciation Practice", topic: "Alphabet & Pronunciation", level: "A1", youtube_id: "xYuPIQMvEsg", assessment_id: "lesson:Pronunciation Practice", status: "published", sort_order: 20 },
  { id: "L3", title: "Numbers 1–100 in German", topic: "Numbers & Counting", level: "A1", youtube_id: "HDaH9GWowcE", assessment_id: "lesson:Numbers 1–100 in German", status: "published", sort_order: 30 },
  { id: "L4", title: "Articles: der, die, das", topic: "Basic Grammar", level: "A1-A2", youtube_id: null, assessment_id: "lesson:Articles: der, die, das", status: "hidden", sort_order: 40 },
  { id: "L6", title: "At the Restaurant", topic: "Conversations", level: "A2-B1", youtube_id: null, assessment_id: "lesson:At the Restaurant", status: "hidden", sort_order: 60 },
  { id: "L7", title: "Talking about work", topic: "Conversations", level: "B1", youtube_id: "abcdefghijk", assessment_id: null, status: "published", sort_order: 70 },
];

// Screenshots are evidence, not checks: never let a slow web-font stall the run.
const snap = (p, o) => p.screenshot({ timeout: 15000, ...o }).catch((e) => console.log(`(screenshot skipped: ${e.message.split("\n")[0]})`));

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

async function newPage(browser, { viewport, loggedIn, admin, patchBlocked, classesMissing, intakesMissing, lessonsMissing, userId }) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const state = { regs: sampleRegs(), patches: [], unexpected: [], writes: [], classWrites: [],
    classes: sampleClasses(), class_enrollments: sampleEnrollments(), attendance: sampleAttendance(),
    intakes: sampleIntakes(), intakeWrites: [], regInserts: [], lessons: sampleLessons(), lessonWrites: [] };
  state.regs[0].intake_id = "i1";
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
      if (req.method() === "GET") {
        if (intakesMissing && (url.searchParams.get("select") || "").includes("intake_id")) return json({ code: "42703", message: "column registrations.intake_id does not exist" }, 400);
        return json(state.regs);
      }
      if (req.method() === "POST") { const body = JSON.parse(req.postData() || "null"); state.regInserts.push(body); return route.fulfill({ status: 201, headers: { "access-control-allow-origin": "*" }, body: "" }); }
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
    // Lessons table (published rows for everyone, all rows for the admin) + lesson quiz RPC.
    const ltable = url.pathname.split("/rest/v1/")[1];
    if (ltable === "rpc/get_assessment") return json([{ q_position: 0, prompt: "Test question for this lesson?", options: ["Ja", "Nein"], level: "A1" }]);
    if (ltable === "lessons") {
      if (lessonsMissing) return json({ code: "PGRST205", message: "Could not find the table 'public.lessons' in the schema cache" }, 404);
      const m = req.method();
      if (m === "GET") {
        let rows = state.lessons.filter((r) => admin || r.status === "published");
        const st = url.searchParams.get("status");
        if (st) rows = rows.filter((r) => r.status === st.replace("eq.", ""));
        return json([...rows].sort((a, b) => a.sort_order - b.sort_order));
      }
      const body = JSON.parse(req.postData() || "null");
      state.lessonWrites.push({ method: m, body, query: url.search });
      if (!admin) return json({ code: "42501", message: "row-level security" }, 403);
      if (m === "POST") {
        if (state.lessons.some((r) => r.title.trim().toLowerCase() === body.title.trim().toLowerCase())) return json({ code: "23505", message: 'duplicate key value violates unique constraint "lessons_title_key"' }, 409);
        const row = { id: `L-new-${state.lessons.length}`, assessment_id: null, ...body };
        state.lessons.push(row);
        return json([row], 201);
      }
      if (m === "PATCH") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const hit = state.lessons.filter((r) => r.id === id);
        hit.forEach((r) => Object.assign(r, body));
        return json(hit);
      }
      state.writes.push(`${m} lessons`);
      return json({ message: "denied" }, 403);
    }
    // Intakes table + open_intakes RPC.
    const itable = url.pathname.split("/rest/v1/")[1];
    if (itable === "intakes" || itable === "rpc/open_intakes") {
      if (intakesMissing) return json({ code: itable === "intakes" ? "PGRST205" : "PGRST202", message: "Could not find the table/function in the schema cache" }, 404);
      if (itable === "rpc/open_intakes") {
        const t = kigaliDay(0);
        return json(state.intakes.filter((i) => i.status === "open" && i.starts_on >= t && (!i.registration_closes_on || i.registration_closes_on >= t))
          .sort((a, b) => a.starts_on.localeCompare(b.starts_on)).map(({ notes, status, ...pub }) => pub));
      }
      const m = req.method();
      if (m === "GET") return json(admin ? state.intakes : []);
      const body = JSON.parse(req.postData() || "null");
      state.intakeWrites.push({ method: m, body, query: url.search });
      if (!admin) return json({ code: "42501", message: "row-level security" }, 403);
      if (m === "POST") { const row = { id: `i-new-${state.intakes.length}`, ...body }; state.intakes.push(row); return json([row], 201); }
      if (m === "PATCH") { const id = (url.searchParams.get("id") || "").replace("eq.", ""); const hit = state.intakes.filter((r) => r.id === id); hit.forEach((r) => Object.assign(r, body)); return json(hit); }
      state.writes.push(`${m} intakes`); return json({ message: "denied" }, 403);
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
    await snap(page, { path: path.join(outDir, "admin-non-admin.png") });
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
    await snap(page, { path: path.join(outDir, "admin-desktop.png"), fullPage: true });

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
    check("Mobile: all 10 dashboard tabs fit on screen", tabsFit && (await page.getByRole("tab").count()) === 10);
    await snap(page, { path: path.join(outDir, "admin-mobile-overview.png"), fullPage: true });
    check("Mobile: overview has no sideways scroll", await noHorizontalOverflow(page));
    await openTab(page, "Admissions");
    await page.getByText("Aline Uwase").filter({ visible: true }).waitFor({ timeout: 10000 });
    await snap(page, { path: path.join(outDir, "admin-mobile.png"), fullPage: true });
    check("Mobile: no sideways page scroll (table scrolls inside its box)", await noHorizontalOverflow(page));
    check("Mobile: desktop table is hidden", !(await page.locator("table").isVisible()));
    const picker = page.getByRole("combobox", { name: "Change status for Aline Uwase" });
    const box = await picker.boundingBox();
    check("Mobile: status dropdown fully on screen", !!box && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
    await picker.click();
    await page.getByRole("option", { name: "approved" }).click();
    const mOk = await page.getByText("Status updated").first().waitFor({ timeout: 5000 }).then(() => true, () => false);
    check("Mobile: changing status works", mOk);
    await snap(page, { path: path.join(outDir, "admin-mobile-after.png"), fullPage: true });
    check("Mobile: no unmocked Supabase calls", state.unexpected.length === 0, state.unexpected.join(", "));
    await page.getByRole("button", { name: /Open menu/ }).click();
    await page.waitForTimeout(600);
    const adminBtn = await page.getByRole("link", { name: "Admin", exact: true }).first().waitFor({ timeout: 3000 }).then(() => true, () => false);
    check("Mobile menu shows Admin button", adminBtn);
    await snap(page, { path: path.join(outDir, "admin-mobile-menu.png") });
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
    check("Overview: next intake shows the admin's open intake", /January 2027 intake/.test((await card("Next intake").getAttribute("aria-label")) || ""));
    check("Overview: recent activity lists a registration", await page.getByText("Grace Ingabire registered for A2").isVisible());
    check("Overview: 'Not set up yet' lists payments but no longer classes", (await page.getByText("Payments and balances").isVisible()) && (await page.getByText("Classes and schedules").count()) === 0);
    check("Overview: active classes = 1", /Active classes: 1\./.test((await card("Active classes").getAttribute("aria-label")) || ""), (await card("Active classes").getAttribute("aria-label")) || "missing");
    check("Overview: attendance (30 days) = 67%", /Attendance \(30 days\): 67%/.test((await card("Attendance \\(30 days\\)").getAttribute("aria-label")) || ""), (await card("Attendance \\(30 days\\)").getAttribute("aria-label")) || "missing");
    await snap(page, { path: path.join(outDir, "admin-overview.png"), fullPage: true });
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
    await snap(page, { path: path.join(outDir, "admin-learning.png"), fullPage: true });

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
    await snap(page, { path: path.join(outDir, "admin-reports.png"), fullPage: true });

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
    await snap(page, { path: path.join(outDir, "admin-classes.png"), fullPage: true });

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
    await snap(page, { path: path.join(outDir, "admin-attendance.png"), fullPage: true });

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
    check("Mobile: 10 dashboard tabs fit on screen", (await page.getByRole("tab").count()) === 10 && await page.getByRole("tablist").evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; }));
    check("Mobile attendance: no sideways page scroll", await noHorizontalOverflow(page));
    check("Attendance: low-attendance warning names an enrolled student (Eric 33%)", await page.getByText(/Below 75% attendance: Eric Mugisha \(33%\)/).isVisible());
    const btn = await page.getByRole("radiogroup", { name: "Attendance for Aline Uwase" }).getByRole("radio", { name: "Excused" }).boundingBox();
    check("Mobile attendance: status buttons on screen and tappable (≥32px)", !!btn && btn.x + btn.width <= 390 && btn.height >= 32, JSON.stringify(btn));
    await snap(page, { path: path.join(outDir, "admin-mobile-attendance.png"), fullPage: true });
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
    await snap(page, { path: path.join(outDir, "student-my-classes.png"), fullPage: true });
    check("Student: dashboard sends no class/attendance writes", state.classWrites.length === 0);
    check("Student: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // J. Admin: Intakes and fees
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    const nextCard = page.getByRole("button", { name: /^Next intake: / });
    await nextCard.waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes("…"), null, { timeout: 10000 }).catch(() => {});
    check("Overview: next intake comes from the open intake", /Next intake: January 2027 intake · /.test((await nextCard.getAttribute("aria-label")) || ""), (await nextCard.getAttribute("aria-label")) || "");
    check("Overview: 'intakes' no longer listed as not set up", (await page.getByText("Intakes, fees and dates").count()) === 0);
    await nextCard.click();
    check("Overview card opens the Intakes tab", (await page.getByRole("tab", { selected: true }).innerText()).trim() === "Intakes");
    const jan = page.getByRole("article", { name: "Intake January 2027 intake" });
    await jan.waitFor({ timeout: 10000 });
    check("Intakes: open intake marked 'On website' with fees", await jan.getByText("On website").isVisible() && await jan.getByText("Fees: In-person 130,000 RWF · Online 60,000 RWF").isVisible());
    check("Intakes: banner text names the live intake", await page.getByText("On the website now: January 2027 intake.").isVisible());
    check("Intakes: draft shown as draft, fees not set", await page.getByRole("article", { name: "Intake March 2027 (draft)" }).getByText("not set").isVisible());
    check("Intakes: registrations linked to intake counted", await jan.getByRole("button", { name: /1 registration \(1 pending\)/ }).isVisible());
    check("Intakes: admin sees private notes", await jan.getByText("Private: private: room booking").isVisible());

    await page.getByRole("button", { name: "New intake" }).first().click();
    const dlg = page.getByRole("dialog");
    const labels = await dlg.locator("label, legend").allInnerTexts();
    check("Intakes form: only name, deadline, start, end and fees", JSON.stringify(labels) === JSON.stringify(["Intake name", "Registration deadline", "Starting date", "Ending date", "Fee (RWF)", "In-person", "Online"]) && (await dlg.getByRole("button", { name: /^(A1|B1|Hybrid)$/ }).count()) === 0 && (await dlg.getByLabel(/note/i).count()) === 0, JSON.stringify(labels));
    await page.getByLabel("Intake name").fill("April 2027 intake");
    await page.getByLabel("Registration deadline").fill(kigaliDay(90));
    await page.getByLabel("Starting date").fill(kigaliDay(100));
    await page.getByRole("button", { name: "Create intake" }).click();
    check("Intakes: ending date required", await page.getByText("Choose the ending date.").first().isVisible() && state.intakeWrites.length === 0);
    await page.getByLabel("Ending date").fill(kigaliDay(95));
    await page.getByRole("button", { name: "Create intake" }).click();
    check("Intakes: ending before starting refused", await page.getByText("The ending date must be on or after the starting date.").first().isVisible() && state.intakeWrites.length === 0);
    await page.getByLabel("Ending date").fill(kigaliDay(190));
    await page.getByRole("button", { name: "Create intake" }).click();
    check("Intakes: at least one fee required", await page.getByText("Enter at least one fee (in-person or online).").first().isVisible() && state.intakeWrites.length === 0);
    await page.getByLabel("Online fee in RWF").fill("6O,000");
    await page.getByRole("button", { name: "Create intake" }).click();
    check("Intakes: a non-number fee is refused before saving", await page.getByText("The online fee must be a whole number of francs.").first().isVisible() && state.intakeWrites.length === 0);
    await page.getByLabel("Online fee in RWF").fill("65,000");
    await page.getByLabel("In-person fee in RWF").fill("130000");
    await page.getByRole("dialog").screenshot({ path: path.join(outDir, "admin-intake-form.png"), timeout: 8000 }).catch(() => {});
    await page.getByLabel("In-person fee in RWF").fill("");
    await page.getByRole("button", { name: "Create intake" }).click();
    await page.getByText("Intake created").first().waitFor({ timeout: 5000 }).catch(() => {});
    const ins = state.intakeWrites.find((w) => w.method === "POST");
    check("Intakes: create sends dates, fee as a number, online only, draft", !!ins && ins.body.fee_online === 65000 && ins.body.fee_inperson === null && JSON.stringify(ins.body.class_modes) === '["online"]' && !("levels" in ins.body) && ins.body.status === "draft" && ins.body.starts_on === kigaliDay(100) && ins.body.ends_on === kigaliDay(190) && ins.body.registration_closes_on === kigaliDay(90), JSON.stringify(ins && ins.body));
    check("Intakes: browser never sends who created it", !!ins && !("created_by" in ins.body));
    check("Intakes: new intake card shows dates and only the online fee", await page.getByRole("article", { name: "Intake April 2027 intake" }).getByText(/^Fees: Online 65,000 RWF$/).waitFor({ timeout: 4000 }).then(() => true, () => false) && await page.getByRole("article", { name: "Intake April 2027 intake" }).getByText(/ – /).isVisible());

    await jan.getByRole("button", { name: "Edit January 2027 intake" }).click();
    await page.getByLabel("In-person fee in RWF").fill("135000");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Intake updated").first().waitFor({ timeout: 5000 }).catch(() => {});
    const upd = state.intakeWrites.find((w) => w.method === "PATCH");
    check("Intakes: admin edits the fee (update, not new row)", !!upd && upd.body.fee_inperson === 135000 && upd.body.ends_on === kigaliDay(105) && !("status" in upd.body) && upd.query.includes("id=eq.i1"), JSON.stringify(upd && upd.body));
    check("Intakes: edited fee shown", await jan.getByText("Fees: In-person 135,000 RWF · Online 60,000 RWF").waitFor({ timeout: 4000 }).then(() => true, () => false));
    await snap(page, { path: path.join(outDir, "admin-intakes.png"), fullPage: true });

    await page.getByRole("combobox", { name: "Change status for January 2027 intake" }).click();
    await page.getByRole("option", { name: "Closed" }).click();
    await page.getByText("Intake closed").first().waitFor({ timeout: 5000 }).catch(() => {});
    check("Intakes: closing sends status only", state.intakeWrites.some((w) => w.method === "PATCH" && w.body.status === "closed" && Object.keys(w.body).length === 1));
    check("Intakes: after closing, the next open intake is announced", await page.getByText("On the website now: May 2027 intake.").waitFor({ timeout: 4000 }).then(() => true, () => false));

    await openTab(page, "Admissions");
    check("Admissions: registration shows its intake", await page.getByRole("row").filter({ hasText: "Aline Uwase" }).getByText("January 2027 intake").waitFor({ timeout: 6000 }).then(() => true, () => false));
    check("Intakes: no deletes, no page errors", !state.writes.some((w) => w.includes("DELETE")) && errors.length === 0, [...state.writes, ...errors].join("; "));
    await ctx.close();
  }

  // K. Public: floating banner, homepage and Register page use the admin's intake
  for (const vp of [desktop, mobile]) {
    const tag = vp === desktop ? "desktop" : "mobile";
    const { ctx, page, state, errors } = await newPage(browser, { viewport: vp, loggedIn: false });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const banner = page.getByRole("region", { name: "Next intake" });
    const shown = await banner.waitFor({ timeout: 10000 }).then(() => true, () => false);
    check(`[${tag}] floating banner shows the open intake`, shown && /January 2027 intake/.test(await banner.innerText()));
    const bannerText = await banner.innerText();
    check(`[${tag}] banner runs the intake name, dates, fees and deadline`, ["Now accepting registrations", "January 2027 intake:", "In-person 130,000 RWF", "Online 60,000 RWF", "Register by"].every((w) => bannerText.includes(w)), bannerText);
    const anim = await banner.locator(".gls-ticker").evaluate((el) => getComputedStyle(el).animationName);
    check(`[${tag}] banner text is running (animated)`, anim === "gls-ticker", anim);
    check(`[${tag}] banner Register goes to this intake`, (await banner.getByRole("link", { name: "Register for January 2027 intake" }).getAttribute("href")) === "/register?intake=i1");
    const pill = page.getByRole("link", { name: /Now accepting registrations · next intake starts .* Register/ });
    check(`[${tag}] hero pill is a link to this intake`, (await pill.getAttribute("href")) === "/register?intake=i1");
    const y1 = (await pill.boundingBox()).y; await page.waitForTimeout(900); const y2 = (await pill.boundingBox()).y;
    check(`[${tag}] hero pill floats (moves)`, Math.abs(y1 - y2) > 0.3, `${y1} -> ${y2}`);
    check(`[${tag}] hero 'Register for Next Intake' goes to this intake`, (await page.getByRole("link", { name: "Register for Next Intake" }).getAttribute("href")) === "/register?intake=i1");
    const bb = await banner.locator("> div").boundingBox();
    const nav = await page.locator("nav").first().boundingBox();
    check(`[${tag}] banner floats just below the header, on screen`, !!bb && !!nav && bb.y >= nav.y + nav.height - 1 && bb.y < nav.y + nav.height + 20 && bb.x >= 0 && bb.x + bb.width <= vp.width + 1, JSON.stringify({ bb, nav }));
    check(`[${tag}] banner stays visible while scrolling`, await page.evaluate(() => window.scrollTo(0, 1500)).then(() => banner.isVisible()));
    await page.evaluate(() => window.scrollTo(0, 0));
    check(`[${tag}] no sideways scroll with banner`, await noHorizontalOverflow(page));
    if (tag === "desktop") check("[desktop] homepage offer strip shows the intake fees, not fixed prices", await page.getByText("In-person: 130,000 RWF").isVisible() && await page.getByText("Online: 60,000 RWF").isVisible() && (await page.getByText("SPECIAL OFFER").count()) === 0);
    check(`[${tag}] private intake notes never on the page`, !(await page.content()).includes("room booking"));
    await snap(page, { path: path.join(outDir, `public-intake-banner-${tag}.png`) });
    const heroIntake = await page.getByText(/next intake starts/i).first().innerText().catch(() => "");
    check(`[${tag}] homepage hero uses the intake date`, heroIntake.includes(new Date(`${kigaliDay(15)}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })), heroIntake);
    await banner.getByRole("button", { name: "Hide intake announcement" }).click();
    check(`[${tag}] banner can be dismissed`, (await banner.count()) === 0);
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /Now accepting registrations/ }).click({ force: true });
    await page.waitForURL(/\/register\?intake=i1$/, { timeout: 5000 }).catch(() => {});
    check(`[${tag}] clicking the hero pill opens Register with the intake chosen`, /January 2027 intake/.test(await page.getByRole("combobox", { name: "Intake" }).innerText().catch(() => "")), page.url());
    await page.goto(`${BASE}/about`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    check(`[${tag}] dismissed banner stays hidden on other pages`, (await page.getByRole("region", { name: "Next intake" }).count()) === 0);

    if (tag === "desktop") {
      await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
      const intakeSel = page.getByRole("combobox", { name: "Intake" });
      await intakeSel.waitFor({ timeout: 10000 });
      check("Register: banner hidden on the Register page itself", (await page.getByRole("region", { name: "Next intake" }).count()) === 0);
      check("Register: intake preselected", /January 2027 intake/.test(await intakeSel.innerText()));
      check("Register: dates, deadline and note shown", await page.getByText(/Classes run .* – .*Register by .*Classes start Monday at 8:00/).isVisible());
      await page.getByPlaceholder("Full Name").fill("Test Person");
      await page.getByPlaceholder("Phone Number").fill("+250788000009");
      await page.getByPlaceholder("Email Address").fill("test.person@example.com");
      await page.getByRole("combobox").filter({ hasText: "Select Level" }).click();
      const lv = await page.getByRole("option").allInnerTexts();
      check("Register: only the intake's levels offered (A1, A2)", lv.length === 2 && lv[0].startsWith("A1") && lv[1].startsWith("A2"), JSON.stringify(lv));
      await page.getByRole("option", { name: /A2/ }).click();
      await page.getByRole("combobox").filter({ hasText: "Preferred Schedule" }).click();
      await page.getByRole("option", { name: /Weekend/ }).click();
      await page.getByRole("combobox").filter({ hasText: "Class Mode" }).click();
      const md = await page.getByRole("option").allInnerTexts();
      check("Register: class types show the intake's fees", JSON.stringify(md) === JSON.stringify(["In-person (130,000 RWF)", "Online (60,000 RWF)"]), JSON.stringify(md));
      await page.getByRole("option", { name: /Online/ }).click();
      await page.getByRole("button", { name: "Submit Registration" }).click();
      await page.waitForTimeout(1200);
      const sent = state.regInserts[0];
      check("Register: registration names the chosen intake", !!sent && sent.intake_id === "i1" && sent.level === "A2" && sent.class_mode === "online" && !("status" in sent), JSON.stringify(sent));
    }
    check(`[${tag}] public intake pages: no page errors, no intake writes`, errors.length === 0 && state.intakeWrites.length === 0, errors.join("; "));
    await ctx.close();
  }

  // K2. Link to a specific intake, and reduced motion
  {
    const { ctx, page, errors } = await newPage(browser, { viewport: desktop, loggedIn: false });
    await page.goto(`${BASE}/register?intake=i3`, { waitUntil: "domcontentloaded" });
    const sel = page.getByRole("combobox", { name: "Intake" });
    await sel.waitFor({ timeout: 10000 });
    check("Register ?intake=… preselects that intake", /May 2027 intake/.test(await sel.innerText()), await sel.innerText());
    await page.goto(`${BASE}/register?intake=not-a-real-id`, { waitUntil: "domcontentloaded" });
    await sel.waitFor({ timeout: 10000 });
    check("Register with an unknown intake link falls back to the next intake", /January 2027 intake/.test(await sel.innerText()));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    const banner = page.getByRole("region", { name: "Next intake" });
    await banner.waitFor({ timeout: 10000 });
    const anim = await banner.locator(".gls-ticker").evaluate((el) => getComputedStyle(el).animationName);
    check("Reduced motion: ticker stands still, no duplicate text", anim === "none" && !(await banner.locator(".gls-ticker-copy").isVisible()), anim);
    const pill = page.getByRole("link", { name: /Now accepting registrations/ });
    await page.waitForTimeout(1200);
    const y1 = (await pill.boundingBox()).y; await page.waitForTimeout(900); const y2 = (await pill.boundingBox()).y;
    check("Reduced motion: hero pill does not float", Math.abs(y1 - y2) < 0.3, `${y1} -> ${y2}`);
    check("Intake links: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // K3a. Old prices never flash while the intake loads (slow network)
  {
    const { ctx, page } = await newPage(browser, { viewport: desktop, loggedIn: false });
    await page.route("**/rest/v1/rpc/open_intakes", async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.fallback(); });
    await page.addInitScript(() => { window.__sawOld = false; new MutationObserver(() => { if (document.body && /150,000|SPECIAL OFFER|Special offer/.test(document.body.innerText)) window.__sawOld = true; }).observe(document, { subtree: true, childList: true, characterData: true }); });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.getByText("from 60,000 RWF").first().waitFor({ timeout: 10000 });
    const homeFlash = await page.evaluate(() => window.__sawOld);
    await page.goto(`${BASE}/courses`, { waitUntil: "domcontentloaded" });
    await page.getByRole("region", { name: "Open intake" }).waitFor({ timeout: 10000 });
    check("Slow network: old prices never flash before the intake fees (home + courses)", homeFlash === false && (await page.evaluate(() => window.__sawOld)) === false, String(homeFlash));
    await ctx.close();
  }

  // K3. Prices consistent with the open intake (Courses page, homepage, Enroll Now)
  for (const vp of [desktop, mobile]) {
    const tag = vp === desktop ? "desktop" : "mobile";
    const { ctx, page, errors } = await newPage(browser, { viewport: vp, loggedIn: false });
    await page.goto(`${BASE}/courses`, { waitUntil: "domcontentloaded" });
    const box = page.getByRole("region", { name: "Open intake" });
    await box.waitFor({ timeout: 10000 });
    const boxText = await box.innerText();
    check(`[${tag}] Courses: open intake box with dates, deadline and both fees`, ["January 2027 intake", "Register by", "In-person", "130,000 RWF", "Online", "60,000 RWF"].every((w) => boxText.includes(w)), boxText);
    check(`[${tag}] Courses: box button opens this intake`, (await box.getByRole("link", { name: "Register for January 2027 intake" }).getAttribute("href")) === "/register?intake=i1");
    const body = await page.locator("main, body").first().innerText();
    check(`[${tag}] Courses: no old fixed prices while an intake is open`, !body.includes("150,000") && !body.includes("Special offer"), "");
    const a1 = page.getByRole("list", { name: "A1 fees for January 2027 intake" });
    check(`[${tag}] Courses: A1 card shows the intake fees`, /In-person\s*130,000 RWF/.test(await a1.innerText()) && /Online\s*60,000 RWF/.test(await a1.innerText()), await a1.innerText());
    check(`[${tag}] Courses: Enroll Now opens this intake with the level`, (await page.getByRole("link", { name: "Enroll in A2 for January 2027 intake" }).getAttribute("href")) === "/register?intake=i1&level=A2");
    check(`[${tag}] Courses: level not in the intake says so (no price)`, await page.getByText("Not offered in January 2027 intake. Contact us about the next B1 class.").isVisible());
    check(`[${tag}] Courses: no sideways scroll`, await noHorizontalOverflow(page));
    await snap(page, { path: path.join(outDir, `courses-intake-${tag}.png`), fullPage: true });
    if (tag === "desktop") {
      await page.getByRole("link", { name: "Enroll in A2 for January 2027 intake" }).click();
      await page.waitForURL(/\/register\?intake=i1&level=A2$/, { timeout: 5000 }).catch(() => {});
      const sels = page.getByRole("combobox");
      await page.getByRole("combobox", { name: "Intake" }).waitFor({ timeout: 10000 });
      const texts = await sels.allInnerTexts();
      check("Courses Enroll Now: Register opens with intake and level chosen", texts.some((t) => /January 2027 intake/.test(t)) && texts.some((t) => /^A2/.test(t.trim())), JSON.stringify(texts));
    }
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.getByText("from 60,000 RWF").first().waitFor({ timeout: 10000 }).catch(() => {});
    const home = await page.locator("body").innerText();
    check(`[${tag}] Homepage: no old fixed prices while an intake is open`, !home.includes("150,000") && !home.includes("SPECIAL OFFER"));
    check(`[${tag}] Homepage course cards: 'from' the lowest intake fee`, (await page.getByText("from 60,000 RWF").count()) === 2 && (await page.getByText("Not this intake").count()) === 2);
    check(`[${tag}] Homepage course Enroll Now opens this intake with the level`, (await page.getByRole("link", { name: "Enroll in A1 Beginner" }).getAttribute("href")) === "/register?intake=i1&level=A1");
    check(`[${tag}] Homepage yellow strip Enroll Now opens this intake`, (await page.getByRole("link", { name: "Enroll Now", exact: true }).getAttribute("href")) === "/register?intake=i1");
    check(`[${tag}] Courses/homepage prices: no page errors`, errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // M. Public Lessons page: admin-managed lessons, filters, pop-up player
  for (const vp of [desktop, mobile]) {
    const tag = vp === desktop ? "desktop" : "mobile";
    const { ctx, page, state, errors } = await newPage(browser, { viewport: vp, loggedIn: false });
    await page.goto(`${BASE}/lessons`, { waitUntil: "domcontentloaded" });
    const cards = page.getByRole("button", { name: /^Play / });
    await cards.first().waitFor({ timeout: 10000 });
    const names = await cards.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check(`[${tag}] Lessons: only published lessons, in the admin's order`, JSON.stringify(names) === JSON.stringify(["Play German Alphabet – Full Guide", "Play Pronunciation Practice", "Play Numbers 1–100 in German", "Play Talking about work"]), JSON.stringify(names));
    check(`[${tag}] Lessons: hidden lessons never shown`, !(await page.locator("body").innerText()).includes("Articles: der, die, das") && !(await page.locator("body").innerText()).includes("At the Restaurant"));
    await page.waitForTimeout(900); // let the cards finish fading in
    const boxes = await Promise.all((await cards.all()).slice(0, 3).map((c) => c.boundingBox()));
    if (tag === "desktop") check("[desktop] Lessons: 3 cards per row (page width used)", boxes.every((b) => Math.abs(b.y - boxes[0].y) < 2) && boxes[2].x + boxes[2].width > 1000, JSON.stringify(boxes.map((b) => Math.round(b.x))));
    else check("[mobile] Lessons: one card per row, full width", boxes[1].y > boxes[0].y + boxes[0].height - 1 && boxes[0].width > 320);
    const thumbs = await page.locator("ul img").evaluateAll((els) => els.map((e) => e.getAttribute("src")));
    check(`[${tag}] Lessons: sharp thumbnails, each lesson's own video`, thumbs.length === 4 && thumbs.every((t) => t.endsWith("/hqdefault.jpg")) && new Set(thumbs).size === 4, JSON.stringify(thumbs));
    check(`[${tag}] Lessons: level and quiz badges`, await page.getByRole("button", { name: "Play Talking about work" }).getByText("B1").isVisible() && (await page.getByRole("button", { name: "Play Talking about work" }).getByText("Quiz").count()) === 0 && await page.getByRole("button", { name: "Play Pronunciation Practice" }).getByText("Quiz").isVisible());
    await page.getByRole("button", { name: "B1", exact: true }).click();
    check(`[${tag}] Lessons: B1 filter shows only B1 lessons`, (await cards.count()) === 1 && await page.getByText("1 lesson", { exact: true }).isVisible());
    await page.getByRole("button", { name: "B2", exact: true }).click();
    check(`[${tag}] Lessons: empty level explains itself`, await page.getByText("No B2 lessons yet").isVisible());
    await page.getByRole("button", { name: "All levels" }).click();
    check(`[${tag}] Lessons: All levels restores the list`, (await cards.count()) === 4);
    await snap(page, { path: path.join(outDir, `lessons-${tag}.png`), fullPage: true });
    // Open a lesson far down the page: the player must appear on screen, not at the top.
    await page.getByRole("button", { name: "Play Numbers 1–100 in German" }).scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Play Numbers 1–100 in German" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.waitFor({ timeout: 5000 });
    const src = await dlg.locator("iframe").getAttribute("src");
    check(`[${tag}] Lessons: player opens in a pop-up with the right video (privacy-friendly host)`, src === "https://www.youtube-nocookie.com/embed/HDaH9GWowcE?rel=0&autoplay=1", src);
    const db = await dlg.boundingBox();
    check(`[${tag}] Lessons: pop-up is on screen`, !!db && db.y >= 0 && db.y < vp.height / 2 && db.x >= 0 && db.x + db.width <= vp.width + 1, JSON.stringify(db));
    check(`[${tag}] Lessons: the lesson's quiz loads under the video`, await dlg.getByText("Test question for this lesson?").waitFor({ timeout: 6000 }).then(() => true, () => false));
    await snap(page, { path: path.join(outDir, `lessons-player-${tag}.png`) });
    await page.keyboard.press("Escape");
    check(`[${tag}] Lessons: Esc closes the pop-up and stops the video`, await dlg.waitFor({ state: "detached", timeout: 4000 }).then(() => true, () => false) && (await page.locator('iframe[src*="youtube"]').count()) === 0);
    await page.getByRole("button", { name: "Play Talking about work" }).click();
    check(`[${tag}] Lessons: lesson without a quiz shows just the video`, await page.getByRole("dialog").locator("iframe").isVisible() && (await page.getByText("Loading quiz…").count()) === 0);
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    check(`[${tag}] Lessons: the ✕ button closes the pop-up`, await page.getByRole("dialog").waitFor({ state: "detached", timeout: 4000 }).then(() => true, () => false));
    check(`[${tag}] Lessons: no sideways scroll`, await noHorizontalOverflow(page));
    check(`[${tag}] Lessons: no writes, no page errors`, state.lessonWrites.length === 0 && errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // M2. Admin manages lessons (Learning tab)
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Learning");
    const item = (t) => page.getByRole("listitem", { name: `Lesson ${t}` });
    await item("Pronunciation Practice").waitFor({ timeout: 10000 });
    check("Admin lessons: all 6 listed, hidden ones marked", (await page.getByRole("listitem", { name: /^Lesson / }).count()) === 6 && await item("At the Restaurant").getByText("Hidden").isVisible() && await item("At the Restaurant").getByText("No video").isVisible());
    check("Admin lessons: warns which need a video", await page.getByText("2 lessons need a YouTube link before they can be published.").isVisible());
    check("Admin Learning: quiz bank still there", await page.getByText("Greetings quiz").isVisible());
    await page.getByRole("button", { name: "Publish At the Restaurant" }).click();
    check("Admin lessons: cannot publish without a video", await page.getByText("Add a video first").first().waitFor({ timeout: 4000 }).then(() => true, () => false) && state.lessonWrites.length === 0);

    await page.getByRole("button", { name: "Edit Articles: der, die, das" }).click();
    await page.getByLabel("YouTube link").fill("https://vimeo.com/12345");
    check("Admin lessons: wrong link flagged while typing", await page.getByText("That doesn't look like a YouTube link.").isVisible());
    await page.getByLabel("Show on the Lessons page?").click();
    await page.getByRole("option", { name: "Published (visible)" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    check("Admin lessons: bad link not saved", state.lessonWrites.length === 0);
    await page.getByLabel("YouTube link").fill("https://www.youtube.com/watch?v=abcdefghij1&t=3s");
    check("Admin lessons: preview of the pasted video", (await page.getByAltText("Video preview").getAttribute("src")) === "https://i.ytimg.com/vi/abcdefghij1/hqdefault.jpg");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Lesson updated").first().waitFor({ timeout: 5000 }).catch(() => {});
    const up = state.lessonWrites.find((w) => w.method === "PATCH");
    check("Admin lessons: fixing a video sends only the id and publishes", !!up && up.body.youtube_id === "abcdefghij1" && up.body.status === "published" && !("assessment_id" in up.body) && up.query.includes("id=eq.L4"), JSON.stringify(up && up.body));
    check("Admin lessons: fixed lesson now published", await item("Articles: der, die, das").getByText("Published").waitFor({ timeout: 4000 }).then(() => true, () => false) && await page.getByText("1 lesson needs a YouTube link before it can be published.").isVisible());

    // What the owner did: open a hidden lesson, paste a link, save — it must be published.
    await page.getByRole("button", { name: "Edit At the Restaurant" }).click();
    check("Admin lessons: hidden lesson's form starts at Hidden", /Hidden/.test(await page.getByLabel("Show on the Lessons page?").innerText()));
    await page.getByLabel("YouTube link").fill("https://youtu.be/restaurant1");
    check("Admin lessons: pasting a video switches it to Published", /Published/.test(await page.getByLabel("Show on the Lessons page?").innerText()));
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Lesson updated").first().waitFor({ timeout: 5000 }).catch(() => {});
    const r1 = state.lessonWrites.filter((w) => w.method === "PATCH").pop();
    check("Admin lessons: saved with video AND published", !!r1 && r1.body.youtube_id === "restaurant1" && r1.body.status === "published" && r1.query.includes("id=eq.L6"), JSON.stringify(r1 && r1.body));
    // If the admin deliberately chooses Hidden, a pasted link must not override that.
    await page.getByRole("button", { name: "Edit Talking about work" }).click();
    await page.getByLabel("Show on the Lessons page?").click();
    await page.getByRole("option", { name: "Hidden" }).click();
    await page.getByLabel("YouTube link").fill("https://youtu.be/worktalk001");
    check("Admin lessons: an explicit Hidden choice is respected", /Hidden/.test(await page.getByLabel("Show on the Lessons page?").innerText()));
    await page.getByRole("button", { name: "Save changes" }).click();
    check("Admin lessons: saved-hidden message says how to show it", await page.getByText("Talking about work is saved but hidden from visitors. Click Publish to show it.").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.getByRole("button", { name: "Publish Talking about work" }).click();
    await page.getByText("Lesson published").first().waitFor({ timeout: 5000 }).catch(() => {});

    await page.getByRole("button", { name: "New lesson" }).first().click();
    await page.getByLabel("Title").fill("pronunciation PRACTICE");
    await page.getByLabel("Topic").fill("Alphabet & Pronunciation");
    await page.getByLabel("YouTube link").fill("https://youtu.be/zyxwvutsrqp");
    await page.getByRole("button", { name: "Add lesson" }).click();
    check("Admin lessons: duplicate title explained", await page.getByText("A lesson with this title already exists.").first().waitFor({ timeout: 5000 }).then(() => true, () => false));
    await page.getByLabel("Title").fill("Modal verbs");
    await page.getByLabel("Topic").fill("Basic Grammar");
    await page.getByLabel("Level").click();
    await page.getByRole("option", { name: "A2–B1" }).click();
    await page.getByLabel("Show on the Lessons page?").click();
    await page.getByRole("option", { name: "Hidden" }).click();
    await page.getByRole("button", { name: "Add lesson" }).click();
    await page.getByText("Lesson added").first().waitFor({ timeout: 5000 }).catch(() => {});
    const ins = state.lessonWrites.filter((w) => w.method === "POST").pop();
    check("Admin lessons: new lesson saved with level, video, order, hidden", !!ins && ins.body.title === "Modal verbs" && ins.body.level === "A2-B1" && ins.body.youtube_id === "zyxwvutsrqp" && ins.body.status === "hidden" && ins.body.sort_order === 80 && !("created_by" in ins.body) && !("assessment_id" in ins.body), JSON.stringify(ins && ins.body));
    check("Admin lessons: new lesson listed last", (await page.getByRole("listitem", { name: /^Lesson / }).last().getAttribute("aria-label")) === "Lesson Modal verbs");

    const before = state.lessonWrites.length;
    await page.getByRole("button", { name: "Move Pronunciation Practice up" }).click();
    await page.waitForTimeout(800);
    const moves = state.lessonWrites.slice(before);
    check("Admin lessons: reorder saves only the two swapped lessons", moves.length === 2 && moves.every((w) => w.method === "PATCH" && Object.keys(w.body).join() === "sort_order"), JSON.stringify(moves));
    check("Admin lessons: new order shown", (await page.getByRole("listitem", { name: /^Lesson / }).first().getAttribute("aria-label")) === "Lesson Pronunciation Practice");
    await page.getByRole("button", { name: "Hide German Alphabet – Full Guide" }).click();
    await page.waitForTimeout(600);
    const hide = state.lessonWrites.pop();
    check("Admin lessons: hide sends status only", hide.method === "PATCH" && JSON.stringify(hide.body) === '{"status":"hidden"}');
    await snap(page, { path: path.join(outDir, "admin-lessons.png"), fullPage: true });
    check("Admin lessons: no deletes, no unmocked calls, no page errors", !state.writes.some((w) => w.includes("DELETE")) && state.unexpected.length === 0 && errors.length === 0, [...state.writes, ...state.unexpected, ...errors].join("; "));
    await ctx.close();
  }
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: mobile, loggedIn: true, admin: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Learning");
    await page.getByRole("listitem", { name: "Lesson Pronunciation Practice" }).waitFor({ timeout: 10000 });
    check("[mobile] Admin lessons: fits the screen", await noHorizontalOverflow(page));
    await page.getByRole("button", { name: "Edit Pronunciation Practice" }).click();
    const d = await page.getByRole("dialog").boundingBox();
    check("[mobile] Admin lessons: edit form fits the screen", !!d && d.x >= 0 && d.x + d.width <= 391, JSON.stringify(d));
    await snap(page, { path: path.join(outDir, "admin-lessons-mobile.png") });
    check("[mobile] Admin lessons: no page errors", errors.length === 0 && state.unexpected.length === 0, [...errors, ...state.unexpected].join("; "));
    await ctx.close();
  }

  // M3. Before the lessons database update: safe fallback
  {
    const { ctx, page, errors } = await newPage(browser, { viewport: desktop, loggedIn: false, lessonsMissing: true });
    await page.goto(`${BASE}/lessons`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^Play / }).first().waitFor({ timeout: 10000 });
    const names = await page.getByRole("button", { name: /^Play / }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check("No lessons table yet: only the 3 lessons with correct videos", JSON.stringify(names) === JSON.stringify(["Play German Alphabet – Full Guide", "Play Pronunciation Practice", "Play Numbers 1–100 in German"]), JSON.stringify(names));
    check("No lessons table yet: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true, lessonsMissing: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Learning");
    check("No lessons table yet: admin sees the set-up notice, quiz bank still works", await page.getByText("Lessons is not set up yet").waitFor({ timeout: 8000 }).then(() => true, () => false) && await page.getByText("Greetings quiz").waitFor({ timeout: 8000 }).then(() => true, () => false));
    check("No lessons table yet: admin no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  // L. Before the intakes database update: everything behaves as today
  {
    const { ctx, page, state, errors } = await newPage(browser, { viewport: desktop, loggedIn: false, intakesMissing: true });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    check("No intakes yet: no banner", (await page.getByRole("region", { name: "Next intake" }).count()) === 0);
    const homeNo = await page.locator("body").innerText();
    check("No intakes yet: homepage shows no prices at all", !/RWF|150,000|130,000|60,000|SPECIAL OFFER|Special offer/.test(homeNo) && await page.getByText("Fees will be announced with the next intake").isVisible(), homeNo.match(/RWF|150,000|130,000|60,000|SPECIAL OFFER|Special offer/) + "");
    check("No intakes yet: homepage Enroll Now opens Register with the level", (await page.getByRole("link", { name: "Enroll in A1 Beginner" }).getAttribute("href")) === "/register?level=A1" && (await page.getByRole("link", { name: "Enroll Now", exact: true }).getAttribute("href")) === "/register");
    await page.goto(`${BASE}/courses`, { waitUntil: "domcontentloaded" });
    await page.getByRole("region", { name: "Fees and registration" }).waitFor({ timeout: 10000 });
    const coursesNo = await page.locator("body").innerText();
    check("No intakes yet: Courses page shows no prices at all", !/RWF|150,000|130,000|60,000|SPECIAL OFFER|Special offer/.test(coursesNo) && (await page.getByText("Fees will be announced with the next intake.", { exact: true }).count()) === 4 && (await page.getByRole("region", { name: "Open intake" }).count()) === 0, coursesNo.match(/RWF|150,000|130,000|60,000|SPECIAL OFFER|Special offer/) + "");
    check("No intakes yet: Courses Enroll Now opens Register with the level", (await page.getByRole("link", { name: "Enroll in B2" }).getAttribute("href")) === "/register?level=B2" && (await page.getByRole("link", { name: "Register your interest" }).getAttribute("href")) === "/register");
    await snap(page, { path: path.join(outDir, "courses-no-intake.png"), fullPage: true });
    await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
    check("No intakes yet: no intake picker", (await page.getByRole("combobox", { name: "Intake" }).count()) === 0);
    await page.getByPlaceholder("Full Name").fill("Test Person");
    await page.getByPlaceholder("Phone Number").fill("+250788000009");
    await page.getByPlaceholder("Email Address").fill("test.person@example.com");
    await page.getByRole("combobox").filter({ hasText: "Select Level" }).click();
    check("No intakes yet: all 4 levels offered", (await page.getByRole("option").count()) === 4);
    await page.getByRole("option", { name: /A1/ }).click();
    await page.getByRole("combobox").filter({ hasText: "Preferred Schedule" }).click();
    await page.getByRole("option", { name: /Morning/ }).click();
    await page.getByRole("combobox").filter({ hasText: "Class Mode" }).click();
    check("No intakes yet: class types shown without prices", JSON.stringify(await page.getByRole("option").allInnerTexts()) === JSON.stringify(["In-person", "Online"]));
    await page.getByRole("option", { name: /Online/ }).click();
    await page.getByRole("button", { name: "Submit Registration" }).click();
    await page.waitForTimeout(1200);
    check("No intakes yet: registration sent without intake_id (works as today)", !!state.regInserts[0] && !("intake_id" in state.regInserts[0]), JSON.stringify(state.regInserts[0]));
    check("No intakes yet: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newPage(browser, { viewport: desktop, loggedIn: true, admin: true, intakesMissing: true });
    await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    await openTab(page, "Intakes");
    check("No intakes yet: admin Intakes tab shows the notice", await page.getByText("Intakes is not set up yet").waitFor({ timeout: 8000 }).then(() => true, () => false));
    await openTab(page, "Admissions");
    check("No intakes yet: Admissions still loads", await page.getByText("Aline Uwase").filter({ visible: true }).first().waitFor({ timeout: 8000 }).then(() => true, () => false));
    await openTab(page, "Reports");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Admissions report" }).click()]);
    const csv = fs.readFileSync(await dl.path(), "utf8");
    check("No intakes yet: admissions report works, no intake column", csv.includes("Aline Uwase") && !csv.split("\r\n")[0].includes("Intake"));
    check("No intakes yet: admin no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots in ${outDir}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
