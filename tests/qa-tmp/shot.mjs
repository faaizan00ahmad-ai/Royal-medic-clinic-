import { chromium } from "@playwright/test";
const [url, file, w] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: Number(w||1280), height: 900 } });
const errs=[]; p.on("console", m => m.type()==="error" && errs.push(m.text().slice(0,200)));
const r = await p.goto(url, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
await p.screenshot({ path: file }); console.log(r.status(), (await p.locator("body").innerText()).length, errs.join("\n"));
await b.close();
