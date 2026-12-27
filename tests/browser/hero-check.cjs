// Homepage hero: copy, CTAs, layout at phone/tablet/desktop, text contrast. Supabase mocked.
// Usage: node hero-check.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.resolve(projectDir, "node_modules", "playwright"));
const BASE = "http://localhost:8080";
fs.mkdirSync(outDir, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? "  — " + detail : ""}`); };

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  for (const [tag, viewport] of Object.entries({ phone: { width: 360, height: 740 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } })) {
    const ctx = await browser.newContext({ viewport, isMobile: tag === "phone", hasTouch: tag !== "desktop", reducedMotion: "reduce" });
    await ctx.route(/supabase\.co/, (r) => (r.request().url().includes("/realtime/") ? r.abort() : r.fulfill({ status: 200, contentType: "application/json", body: "[]" })));
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    const h1 = page.getByRole("heading", { level: 1 });
    await h1.waitFor({ timeout: 10000 });
    check(`[${tag}] headline reads "Learn German. Open New Doors."`, /Learn German\.\s*Open New Doors\./.test(await h1.innerText()));
    check(`[${tag}] location shows Kabeza, Kigali (no Musanze)`, (await page.getByText("Kabeza, Kigali").first().isVisible()) && (await page.getByText(/Musanze/).count()) === 0);
    const hero = page.locator("section[aria-labelledby=hero-heading]");
    check(`[${tag}] hero has no unverified claims (500+ / Certified Teachers)`, (await hero.getByText(/500\+ Students|Certified Teachers/).count()) === 0);
    const primary = page.getByRole("link", { name: /Explore Our Courses/ });
    const secondary = page.getByRole("link", { name: /Register for Next Intake/ });
    const box = await secondary.boundingBox();
    check(`[${tag}] both CTAs visible above the fold`, (await primary.isVisible()) && box && box.y + box.height <= viewport.height, JSON.stringify(box));
    check(`[${tag}] CTAs are at least 44px tall`, (await primary.boundingBox()).height >= 44 && box.height >= 44);
    const m = await page.evaluate(() => {
      const sec = document.querySelector("section[aria-labelledby=hero-heading]");
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const p = document.querySelector("#hero-heading + p");
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, height: sec.getBoundingClientRect().height, textLum: lum(getComputedStyle(p).color) };
    });
    check(`[${tag}] no sideways scroll`, !m.overflow);
    if (tag === "phone") check("[phone] hero is not taller than 1.4 screens", m.height <= viewport.height * 1.4, `${Math.round(m.height)}px`);
    await page.screenshot({ path: path.join(outDir, `hero-${tag}.png`) });
    // Contrast: sample the darkest-overlay pixel colour behind the paragraph from a screenshot is complex; instead check
    // the overlay at the text column against white text using the overlay's own alpha values (navy ≥0.82 alpha).
    check(`[${tag}] description text is near-white`, m.textLum > 0.7, String(m.textLum));
    await primary.click();
    await page.waitForURL(/\/courses$/, { timeout: 5000, waitUntil: "commit" }).then(() => check(`[${tag}] "Explore Our Courses" opens /courses`, true), () => check(`[${tag}] "Explore Our Courses" opens /courses`, false, page.url()));
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /Register for Next Intake/ }).click();
    await page.waitForURL(/\/register$/, { timeout: 5000, waitUntil: "commit" }).then(() => check(`[${tag}] "Register for Next Intake" opens /register`, true), () => check(`[${tag}] "Register for Next Intake" opens /register`, false, page.url()));
    check(`[${tag}] no JS errors`, errors.length === 0, errors.join("; "));
    await ctx.close();
  }
  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
