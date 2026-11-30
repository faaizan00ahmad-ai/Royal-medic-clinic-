import { chromium, devices } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const base = process.argv[2] || "http://localhost:3200";
const browser = await chromium.launch();
const out = (...a) => console.log(...a);
// 1. Cookie consent / third-party requests on fresh context
{
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  const third = []; page.on("request", r => { const u = new URL(r.url()); if (!/localhost/.test(u.hostname)) third.push(u.hostname + u.pathname.slice(0,40)); });
  for (const p of ["/", "/contact", "/services", "/about"]) { await page.goto(base + p, { waitUntil: "networkidle" }); }
  out("THIRD-PARTY before consent:", JSON.stringify([...new Set(third)]));
  out("cookies before consent:", (await ctx.cookies()).map(c => c.name).join(","));
  const banner = page.locator("[role=dialog], .cookie, #cookie-banner, [aria-label*=ookie]").first();
  out("banner visible:", await banner.isVisible().catch(()=>false));
  const btns = await page.getByRole("button").filter({ hasText: /accept|reject|settings|manage/i }).all();
  for (const b of btns) { const bb = await b.boundingBox(); const cls = await b.getAttribute("class"); out("  btn", JSON.stringify(await b.innerText()), cls, bb && Math.round(bb.width)+"x"+Math.round(bb.height)); }
  // map placeholder on contact
  await page.goto(base + "/contact", { waitUntil: "networkidle" });
  out("contact map iframe count:", await page.locator("iframe").count(), "| load map button:", await page.getByRole("button", { name: /load map/i }).count(), "| directions link:", await page.getByRole("link", { name: /directions/i }).count());
  // accept
  const acc = page.getByRole("button", { name: /accept/i }).first();
  if (await acc.count()) { await acc.click(); await page.waitForTimeout(1500); out("cookies after accept:", (await ctx.cookies()).map(c => c.name + "=" + c.value.slice(0,40) + " exp:" + Math.round((c.expires*1000 - Date.now())/86400000) + "d").join(" ; ")); }
  out("THIRD-PARTY after accept:", JSON.stringify([...new Set(third)]));
  const cs = page.getByRole("button", { name: /cookie settings/i }).or(page.getByRole("link", { name: /cookie settings/i }));
  out("footer cookie settings:", await cs.count());
  await ctx.close();
}
// 2. Home content
{
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  const t = await page.locator("body").innerText();
  const checks = { bookBtn: /Book an appointment|Book now/i, phone: /051|08\d/, address: /Barronstrand/, hours: /10\s?pm|22:00/i, why: /Why patients/i, rating: /rating|reviews|★|Google/i, emergency: /112/, price: /€\s?\d+/ };
  out("HOME content:", Object.entries(checks).map(([k, r]) => k + "=" + r.test(t)).join(" "));
  out("header nav:", (await page.locator("header a").allInnerTexts()).map(s=>s.trim()).filter(Boolean).join(" | "));
  out("footer links:", (await page.locator("footer a, footer button").allInnerTexts()).map(s=>s.trim()).filter(Boolean).join(" | "));
  out("footer IMC:", ((await page.locator("footer").innerText()).match(/.{0,40}(IMC|Medical Council).{0,40}/) || ["none"])[0]);
  await ctx.close();
}
// 3. Mobile: overflow, sticky bar, menu
{
  const ctx = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 375, height: 740 } }); const page = await ctx.newPage();
  for (const p of ["/", "/services", "/services/gp-consultation", "/prices", "/faqs", "/contact", "/about", "/book", "/privacy", "/evening-weekend-gp-waterford"]) {
    await page.goto(base + p, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(400);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2)); await page.waitForTimeout(200);
    const sticky = await page.locator("a:visible").filter({ hasText: /^\s*Book( now)?\s*$/i }).evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length);
    const call = await page.locator("a[href^='tel:']:visible").evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e.closest('*')).position; }).length);
    out("MOBILE", p, "overflowPx=" + ov, "stickyBookVisibleMidScroll=" + sticky, "telVisible=" + call);
  }
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
  const menu = page.getByRole("button", { name: /menu/i }).first();
  out("mobile menu button:", await menu.count(), await menu.getAttribute("aria-expanded").catch(()=>null));
  if (await menu.count()) { await menu.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(300); out("  after Enter aria-expanded:", await menu.getAttribute("aria-expanded"), "links visible:", await page.locator("nav a:visible").count()); }
  await ctx.close();
}
// 4. FAQ accordion
{
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(base + "/faqs", { waitUntil: "domcontentloaded" });
  const n1 = await page.locator("[aria-expanded]").count(); const det = await page.locator("details").count();
  out("FAQ aria-expanded count:", n1, "details count:", det);
  const t = await page.locator("main").innerText(); out("FAQ mentions medical card:", /medical card/i.test(t), "cancel:", /cancel/i.test(t));
  // 404
  const r = await page.goto(base + "/services/zzz-not-real"); out("404 status:", r.status(), "links:", (await page.locator("main a").allInnerTexts()).join("|"));
  // service detail
  await page.goto(base + "/services/gp-consultation"); out("svc book link:", await page.getByRole("link", { name: /book/i }).evaluateAll(e => e.map(x => x.getAttribute("href")).filter(h=>h.includes("service")).slice(0,3)));
  await page.goto(base + "/services/repeat-prescription"); const rt = await page.locator("main").innerText(); out("repeat rx: book link:", await page.locator("main a[href*='/book?service=repeat']").count(), "tel:", await page.locator("main a[href^='tel:']").count(), "contact link:", await page.locator("main a[href='/contact']").count());
  await page.goto(base + "/about"); const at = await page.locator("main").innerText(); out("about IMC:", (at.match(/.{0,50}(Medical Council|IMC).{0,50}/)||["none"])[0].replace(/\n/g," "));
  await page.goto(base + "/contact"); const ct = await page.locator("main").innerText(); out("contact:", ["X91 W68E","Barronstrand","Accessib","Finding","112","step-free"].map(k=>k+"="+ct.includes(k)).join(" "));
  out("contact hours text:", (ct.match(/(Mon|Monday)[\s\S]{0,300}/)||["?"])[0].replace(/\n/g," / ").slice(0,300));
  await ctx.close();
}
// 5. axe
{
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  for (const p of ["/", "/services", "/services/gp-consultation", "/prices", "/faqs", "/contact", "/about", "/book", "/privacy", "/admin/login"]) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    out("AXE", p, res.violations.length ? res.violations.map(v => `${v.id}[${v.impact}]x${v.nodes.length}`).join(", ") : "0 violations");
  }
  await ctx.close();
}
await browser.close();
