// End-to-end booking check for the Flutter app's web build. See mobile/tool/web-e2e/README.md.
const { chromium } = require("playwright");
const path = require("node:path");
const OUT = process.env.OUT ?? path.join(__dirname, "out");
require("node:fs").mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ["--no-proxy-server"] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const named = (n) => p.locator(`[aria-label="${n}"]`).or(p.getByText(n, { exact: true }));
  const dump = async () => console.log("TEXT:", (await p.locator("flt-semantics-host").innerText()).replace(/\s+/g, " ").slice(0, 900));
  try {
  p.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 200)));
  const shot = async (n) => { await p.waitForTimeout(800); await p.screenshot({ path: path.join(OUT, n + ".png") }); console.log("shot", n); };
  const tap = async (loc) => { const l = loc.first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await l.click(); await p.waitForTimeout(600); };
  await p.goto("http://localhost:4600/");
  await p.waitForTimeout(5000);
  await p.locator("flt-semantics-placeholder").evaluate((e) => e.click());
  await p.waitForTimeout(1500);
  await p.mouse.click(351, 815); await p.waitForTimeout(900);
  await shot("06-clinic");
  await p.mouse.click(195, 815); await p.waitForTimeout(1200);
  await shot("07-book-service");
  await tap(p.getByText("GP Consultation"));
  await p.waitForTimeout(2500);
  await shot("08-time");
  await p.getByText(/^\d{2}:\d{2}$/).nth(Math.floor(Math.random()*10)).click(); await p.waitForTimeout(600);
  await p.waitForTimeout(2000);
  await shot("09-who");
  await tap(named("Continue"));
  await p.waitForTimeout(800);
  const fill = async (name, v) => { for (let a = 0; a < 3; a++) { const f = p.getByRole("textbox", { name }).first(); await f.scrollIntoViewIfNeeded().catch(() => {}); await f.click({ force: true }); await p.waitForTimeout(300); await p.keyboard.press("Control+A"); await p.keyboard.press("Backspace"); await p.keyboard.type(v, { delay: 15 }); await p.waitForTimeout(300); const got = await p.getByRole("textbox", { name }).first().inputValue().catch(() => ""); if (got === v) return; console.log("retry", String(name), got); } };
  await fill(/^First name/, "Aoife");
  await fill(/^Surname/, "Byrne");
  await p.keyboard.press("Escape").catch(() => {});
  await fill(/^Day/, "1");
  await tap(p.getByRole("button", { name: /^Month/ }).or(p.getByText("Month", { exact: true })));
  await p.waitForTimeout(900);
  await p.mouse.click(150, 428); await p.waitForTimeout(700);
  await fill(/^Year/, "1990");
  await tap(named("Female"));
  await fill(/^Address line 1/, "1 Main Street");
  await fill(/^Town or city/, "Dublin");
  await fill(/^Eircode/, "D02X285");
  await fill(/^Mobile number/, "086 123 4567");
  await fill(/^Email address/, "aoife.demo@gmial.com");
  await p.waitForTimeout(600);
  await shot("10-details-email-hint");
  await named("aoife.demo@gmail.com").first().click({ force: true }); await p.waitForTimeout(600);
  console.log("email now", await p.getByRole("textbox", { name: /^Email address/ }).first().inputValue());
  for (const [n, v] of [[/^Address line 1/, "1 Main Street"], [/^Town or city/, "Dublin"], [/^Eircode/, "D02X285"], [/^Mobile number/, "086 123 4567"]]) {
    const got = await p.getByRole("textbox", { name: n }).first().inputValue();
    if (got !== v) await fill(n, v);
  }
  await shot("11-details");
  await tap(named("Continue to health questions"));
  await p.waitForTimeout(3500);
  await p.mouse.move(195, 400); for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, -600); await p.waitForTimeout(80); }
  await p.waitForTimeout(500);
  await shot("12-questions");
  await p.getByRole("checkbox", { name: /^Severe chest pain/ }).first().click(); await p.waitForTimeout(700);
  await shot("13-red-flag");
  await p.getByRole("checkbox", { name: "None of these" }).first().click(); await p.waitForTimeout(500);
  await shot("13b-none");
  await p.getByRole("textbox").first().click({ force: true }); await p.keyboard.type("Sore throat for 4 days", { delay: 10 });
  await p.keyboard.press("Tab").catch(() => {});
  for (let i = 0; i < 6; i++) {
    for (const el of [
      ...(await p.getByRole("radio", { name: /^No\b/ }).all()),
      ...(await p.getByRole("checkbox", { name: /^None/ }).all()),
      ...(await p.locator('[aria-label="No"]').all()),
      ...(await p.getByRole("radio", { name: "A new problem" }).all()),
    ]) {
      const st = (await el.getAttribute("aria-checked")) ?? (await el.getAttribute("aria-selected"));
      if (st === "true") continue;
      await el.scrollIntoViewIfNeeded().catch(() => {});
      await el.click({ force: true }).catch(() => {}); await p.waitForTimeout(150);
    }
    for (const tb of await p.getByRole("textbox").all()) {
      if (!(await tb.inputValue().catch(() => "x"))) { await tb.click({ force: true }); await p.keyboard.type("Not sure", { delay: 5 }); }
    }
    await named("Review booking").first().click(); await p.waitForTimeout(1200);
    const txt = await p.locator("flt-semantics-host").innerText();
    if (txt.includes("Check and confirm")) break;
    console.log("pass", i, txt.replace(/\s+/g, " ").slice(-200));
    if (i === 0) await shot("13c-first-missing");
  }
  await shot("14-review");
  await p.getByRole("radio", { name: /^Pay at the clinic/ }).first().click({ force: true });
  for (const cb of await p.getByRole("checkbox").all()) {
    const name = (await cb.getAttribute("aria-label")) ?? (await cb.innerText());
    if (/clinic news/.test(name)) continue;
    if ((await cb.getAttribute("aria-checked")) === "true") continue;
    await cb.scrollIntoViewIfNeeded().catch(() => {}); await cb.click({ force: true }); await p.waitForTimeout(150);
  }
  await p.mouse.move(195, 400); for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, 600); await p.waitForTimeout(60); }
  await shot("15-review-consents");
  await p.getByText(/^Book (appointment|and pay)/).first().click({ force: true });
  await p.waitForTimeout(4000);
  await shot("16-done-confirmed");
  await dump();
  await named("Done").first().click({ force: true }); await p.waitForTimeout(1500);
  await shot("17-my-visits-confirmed");
  await p.mouse.click(39, 815); await p.waitForTimeout(1500);
  await shot("18-home-after");
  await b.close();
} catch (e) { console.log('ERR', String(e).slice(0,300)); await p.screenshot({ path: path.join(OUT, 'err.png') }); await dump(); process.exit(1); } })();
