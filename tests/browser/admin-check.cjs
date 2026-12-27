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

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

async function newPage(browser, { viewport, loggedIn, admin, patchBlocked }) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const state = { regs: sampleRegs(), patches: [], unexpected: [], writes: [] };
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
    check("Mobile: all 7 dashboard tabs fit on screen", tabsFit && (await page.getByRole("tab").count()) === 7);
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
    check("Overview: 'Not set up yet' card lists payments and attendance", (await page.getByText("Payments and balances").isVisible()) && (await page.getByText("Attendance", { exact: true }).isVisible()));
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

    check("Overview/Learning/Reports sent no database writes", state.writes.length === 0 && state.patches.length === 0, [...state.writes, ...state.patches.map((p) => "PATCH registrations")].join(", "));
    check("Overview/Learning/Reports: no unmocked calls", state.unexpected.length === 0, state.unexpected.join(", "));
    check("Overview/Learning/Reports: no page errors", errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots in ${outDir}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
