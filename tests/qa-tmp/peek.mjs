import { chromium } from "@playwright/test";
const [base, ...paths] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage();
for (const path of paths) { await p.goto(base + path, { waitUntil: "domcontentloaded" }); console.log("=====", path, "\n" + (await p.locator("body").innerText()).replace(/\n{2,}/g, "\n").slice(0, 3500)); }
await b.close();
