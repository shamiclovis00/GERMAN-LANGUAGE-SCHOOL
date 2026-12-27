// Every public page at phone / tablet / desktop widths, Supabase mocked (empty).
// Checks: sideways overflow, JS errors, unnamed buttons/links, images without
// alt text, and internal links that lead to the 404 page.
// Usage: node responsive-audit.cjs <projectDir> <outDir>
const path = require("path");
const fs = require("fs");
const [projectDir, outDir] = process.argv.slice(2);
const { chromium } = require(path.resolve(projectDir, "node_modules", "playwright"));
const BASE = "http://localhost:8080";
fs.mkdirSync(outDir, { recursive: true });

const PAGES = ["/", "/about", "/courses", "/lessons", "/books", "/teachers", "/contact", "/register", "/login", "/placement-test", "/verify", "/reset-password", "/dashboard", "/admin", "/assignments"];
const SIZES = { phone: { width: 360, height: 780 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? "  — " + detail : ""}`); };

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const internalLinks = new Set();
  for (const [size, viewport] of Object.entries(SIZES)) {
    const ctx = await browser.newContext({ viewport, isMobile: size === "phone", hasTouch: size !== "desktop" });
    await ctx.route(/supabase\.co/, (route) => {
      const p = new URL(route.request().url()).pathname;
      if (p.includes("/realtime/")) return route.abort();
      if (p.includes("/rpc/get_assessment")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ q_position: 0, prompt: "Wie heißt du?", options: ["Ich heiße Ana", "Gut", "Ja", "Nein"], level: "A1" }]) });
      return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    });
    const page = await ctx.newPage();
    for (const route of PAGES) {
      const errors = [];
      const onErr = (e) => errors.push(e.message);
      page.on("pageerror", onErr);
      await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(900);
      const audit = await page.evaluate(() => {
        const name = (el) => (el.getAttribute("aria-label") || el.textContent || el.getAttribute("title") || "").trim();
        const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
        const wide = [...document.querySelectorAll("body *")].filter((el) => visible(el) && el.getBoundingClientRect().right > window.innerWidth + 1 && !el.closest("[data-radix-scroll-area-viewport], .overflow-x-auto, .overflow-hidden")).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")}`);
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          wide,
          unnamed: [...document.querySelectorAll("button, a[href]")].filter((el) => visible(el) && !name(el) && !el.querySelector("img[alt]:not([alt=''])")).map((el) => el.outerHTML.slice(0, 90)),
          noAlt: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).map((i) => i.src.slice(-40)),
          links: [...document.querySelectorAll("a[href^='/']")].map((a) => a.getAttribute("href").split("?")[0].split("#")[0]),
          is404: /404|not found/i.test(document.querySelector("h1")?.textContent || ""),
        };
      });
      audit.links.forEach((l) => internalLinks.add(l));
      const tag = `[${size}] ${route}`;
      check(`${tag} no sideways scroll`, !audit.overflow, audit.wide.join(", "));
      check(`${tag} every button/link has a name`, audit.unnamed.length === 0, audit.unnamed.join(" | "));
      check(`${tag} images have alt text`, audit.noAlt.length === 0, audit.noAlt.join(", "));
      check(`${tag} no JS errors`, errors.length === 0, errors.join("; "));
      check(`${tag} page renders (not 404)`, !audit.is404);
      if (size === "phone") await page.screenshot({ path: path.join(outDir, `audit-phone${route.replace(/\//g, "_") || "_home"}.png`), fullPage: true });
      page.off("pageerror", onErr);
    }
    await ctx.close();
  }
  // Every internal link found on any page must render a real page.
  const ctx = await browser.newContext();
  await ctx.route(/supabase\.co/, (r) => (r.request().url().includes("/realtime/") ? r.abort() : r.fulfill({ status: 200, contentType: "application/json", body: "[]" })));
  const page = await ctx.newPage();
  for (const link of internalLinks) {
    await page.goto(`${BASE}${link}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    const is404 = await page.evaluate(() => /404|not found/i.test(document.querySelector("h1")?.textContent || ""));
    check(`internal link ${link} works`, !is404);
  }
  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
