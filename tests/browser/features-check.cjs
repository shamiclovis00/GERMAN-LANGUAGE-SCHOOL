// Browser checks for levels/certificates screens, ALL Supabase traffic mocked.
// Usage: node features-check.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.join(projectDir, "node_modules", "playwright"));
const BASE = "http://localhost:8080";
const REF = "pfebumlfjqadipsgeupq";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const S1 = "bbbbbbbb-0000-4000-8000-000000000001";
const S2 = "bbbbbbbb-0000-4000-8000-000000000002";
fs.mkdirSync(outDir, { recursive: true });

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
    quiz: [{ id: "q1", user_id: S1, lesson_id: "A1-week-1", score: 9, total: 10, completed_at: "2026-12-01" }, { id: "q2", user_id: S2, lesson_id: "B1-week-1", score: 5, total: 10, completed_at: "2026-12-01" }],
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
    if (p.endsWith("/registrations") && method === "GET") return json([]);
    if (p.endsWith("/user_roles")) return who === ADMIN ? json({ role: "admin" }) : json(null, 406);
    if (p.endsWith("/profiles")) {
      if (method === "GET") { let rows = db.profiles; if (eq("id")) rows = rows.filter((r) => r.id === eq("id")); return json(single ? rows[0] ?? null : rows); }
      if (method === "PATCH") {
        const id = eq("id");
        if (who !== ADMIN && "level" in body) return json({ message: "Only administrators can change the official level" }, 403);
        db.profiles = db.profiles.map((r) => (r.id === id ? { ...r, ...body, ...("level" in body ? { level_updated_by: who } : {}) } : r));
        return json(db.profiles.filter((r) => r.id === id));
      }
    }
    if (p.endsWith("/quiz_results")) {
      if (method === "GET") { let rows = db.quiz; if (eq("user_id")) rows = rows.filter((r) => r.user_id === eq("user_id")); if (eq("lesson_id")) rows = rows.filter((r) => r.lesson_id === eq("lesson_id")); return json(rows); }
      if (method === "POST") { db.quiz.push({ id: "qn", ...body }); return json(null, 201); }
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
      const c = db.certs.find((x) => x.verification_code === String(body._code).trim().toUpperCase() && x.status !== "unverified");
      return json(c ? [{ full_name: c.full_name, level: c.level, issued_at: c.issued_at, status: c.status }] : []);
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
      await page.getByRole("button", { name: /^A\s/ }).click();
      const next = page.getByRole("button", { name: /Next Question|See My Results/ });
      const label = await next.innerText();
      await next.click();
      if (label.includes("See My Results")) break;
    }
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
    check(`[${tag}] Unverified legacy number is not accepted`, await page.getByText("No certificate found").waitFor({ timeout: 5000 }).then(() => true, () => false));
    if (tag === "mobile") check("[mobile] Verify page: no sideways scroll", await noOverflow(page));
    check(`[${tag}] Verify page: no JS errors`, errors.length === 0, errors.join("; "));
    await ctx.close();
  }

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
