// Navigation regression: header items never overlap, the school name stays on one
// line, and every link works from the desktop bar and the compact menu.
// Widths cover phone, tablet (768/820), the 1024px switch point and desktop.
// Usage: node nav-check.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.resolve(projectDir, "node_modules", "playwright"));
const BASE = "http://localhost:8080";
const REF = "pfebumlfjqadipsgeupq";
const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
fs.mkdirSync(outDir, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? "  — " + detail : ""}`); };
const LINKS = [["Home", "/"], ["About", "/about"], ["Courses", "/courses"], ["Lessons", "/lessons"], ["Books", "/books"], ["Contact", "/contact"]];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const adminSession = () => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: ADMIN, exp, role: "authenticated" })}.sig`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp,
    user: { id: ADMIN, aud: "authenticated", role: "authenticated", email: "admin@test", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
};

async function context(browser, width, signedIn) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 500, hasTouch: width < 1024 });
  await ctx.route(/supabase\.co/, (r) => {
    const u = r.request().url();
    if (u.includes("/realtime/")) return r.abort();
    if (u.includes("/user_roles")) return signedIn ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ role: "admin" }) }) : r.fulfill({ status: 406, contentType: "application/json", body: "null" });
    return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  if (signedIn) await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, JSON.stringify(adminSession())]);
  return ctx;
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  for (const width of [360, 768, 820, 1024, 1280, 1440]) {
    for (const signedIn of [false, true]) {
      const tag = `[${width}px${signedIn ? ", admin" : ""}]`;
      const ctx = await context(browser, width, signedIn);
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(BASE + "/about", { waitUntil: "domcontentloaded" });
      await page.locator("nav").first().waitFor();
      if (signedIn) await page.getByRole("link", { name: "Dashboard" }).first().waitFor({ state: "attached", timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        const nav = document.querySelector("nav > div");
        const kids = [...nav.children].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
        const rects = kids.map((el) => el.getBoundingClientRect());
        let overlap = null;
        for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i], b = rects[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap = `${kids[i].tagName}#${i} x ${kids[j].tagName}#${j}`;
        }
        const name = [...nav.querySelectorAll("a div")].find((d) => d.textContent.trim() === "German Language School");
        const lh = parseFloat(getComputedStyle(name).lineHeight) || 20;
        return { overlap, nameLines: Math.round(name.getBoundingClientRect().height / lh), navHeight: nav.getBoundingClientRect().height, overflow: document.documentElement.scrollWidth > innerWidth + 1, right: Math.max(...rects.map((r) => r.right)) };
      });
      check(`${tag} header items do not overlap`, !m.overlap, m.overlap);
      check(`${tag} school name on one line`, m.nameLines === 1, `${m.nameLines} lines`);
      check(`${tag} header fits the screen`, !m.overflow && m.right <= width + 1 && m.navHeight <= 64, JSON.stringify(m));
      const desktop = width >= 1024;
      const toggle = page.getByRole("button", { name: /Open menu/ });
      check(`${tag} ${desktop ? "full menu shown, no menu button" : "menu button shown"}`, desktop ? !(await toggle.isVisible()) && (await page.getByRole("link", { name: "Courses", exact: true }).first().isVisible()) : await toggle.isVisible());
      if (!signedIn) {
        for (const [label, route] of LINKS) {
          if (!desktop) await page.getByRole("button", { name: /Open menu/ }).click();
          await page.getByRole("link", { name: label, exact: true }).filter({ visible: true }).first().click();
          const ok = await page.waitForURL((u) => new URL(u).pathname === route, { timeout: 5000, waitUntil: "commit" }).then(() => true, () => false);
          check(`${tag} "${label}" opens ${route}`, ok, page.url());
          if (!desktop) check(`${tag} menu closes after choosing ${label}`, await page.getByRole("button", { name: /Open menu/ }).isVisible());
        }
        if (!desktop) await page.getByRole("button", { name: /Open menu/ }).click();
        await page.getByRole("link", { name: /Sign In/ }).filter({ visible: true }).first().click();
        check(`${tag} "Sign In" opens /login`, await page.waitForURL(/\/login$/, { timeout: 5000, waitUntil: "commit" }).then(() => true, () => false));
        if (!desktop) await page.getByRole("button", { name: /Open menu/ }).click();
        await page.getByRole("link", { name: /Register Now/ }).filter({ visible: true }).first().click();
        check(`${tag} "Register Now" opens /register`, await page.waitForURL(/\/register$/, { timeout: 5000, waitUntil: "commit" }).then(() => true, () => false));
      } else {
        if (!desktop) await page.getByRole("button", { name: /Open menu/ }).click();
        check(`${tag} Admin and Dashboard buttons visible`, (await page.getByRole("link", { name: /^Admin$/ }).filter({ visible: true }).count()) > 0 && (await page.getByRole("link", { name: /Dashboard/ }).filter({ visible: true }).count()) > 0);
      }
      if (!signedIn) await page.screenshot({ path: path.join(outDir, `nav-${width}.png`), clip: { x: 0, y: 0, width, height: 80 } });
      check(`${tag} no JS errors`, errors.length === 0, errors.join("; "));
      await ctx.close();
    }
  }
  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
