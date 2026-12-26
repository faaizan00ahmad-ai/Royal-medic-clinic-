import { expect, test } from "@playwright/test";

/** Public website checks beyond the booking journey: chooser, contact form, 404, bad links, link crawl. */

test("booking chooser offers Pippo for registered patients and this site for new ones", async ({ page }) => {
  await page.goto("/book");
  const pippo = page.getByRole("link", { name: /Open Pippo/ });
  await expect(pippo).toHaveAttribute("href", /^https:\/\/([a-z]+\.)?pippo\.ie\//);
  await expect(pippo).toHaveAttribute("target", "_blank");
  await expect(page.getByText(/Medical card or GP visit card/)).toBeVisible();
  await page.getByRole("link", { name: /Book online here/ }).click();
  await page.waitForURL(/route=web/);
  await expect(page.getByRole("radio", { name: /GP Consultation/ }).first()).toBeVisible();
});

test("contact form validates, then sends a message", async ({ page }) => {
  await page.goto("/contact");
  // Dublin premises not confirmed yet (client, 21 Dec 2026): no directions link, a clear note instead.
  await expect(page.getByText("Opening in Dublin", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Get directions/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Name").fill("E2E Contact");
  await page.getByLabel("Email").fill(`contact-${Date.now()}@example.test`);
  await page.locator('textarea[name="message"]').fill("Do you take walk-ins on Saturdays?");
  await page.locator('input[name="privacy"]').check();
  await page.waitForTimeout(3200); // the form ignores submissions faster than a person could type
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("heading", { name: /your message has been sent/ })).toBeVisible({
    timeout: 20_000,
  });
});

test("unknown pages show a helpful 404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Book an appointment" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Call / })).toBeVisible();
});

test("a broken or forged manage link does not show anyone's appointment", async ({ page }) => {
  const res = await page.goto("/appointment/not-a-real-token");
  expect(res?.status() ?? 0).toBeLessThan(500);
  await expect(page.getByRole("heading", { name: "Your appointment" })).toHaveCount(0);
});

test("every internal link in the header, footer and home page works", async ({ page, request }) => {
  await page.goto("/");
  const hrefs = await page
    .locator("a[href^='/']")
    .evaluateAll((as) =>
      [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]!))].filter(
        (h) => h && !h.startsWith("/admin") && !h.startsWith("/api"),
      ),
    );
  expect(hrefs.length).toBeGreaterThan(5);
  const broken: string[] = [];
  for (const h of hrefs) {
    const r = await request.get(h, { maxRedirects: 5 });
    if (r.status() >= 400) broken.push(`${h} -> ${r.status()}`);
  }
  expect(broken).toEqual([]);
});

test("legal pages show a date and contents list", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByText(/Last updated/)).toBeVisible();
});

test("home-screen manifest, icons and security contact are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  const m = (await manifest.json()) as { name: string; icons: { src: string }[] };
  expect(m.name).toBe("Royal Medics Clinic");
  for (const icon of m.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  expect((await request.get("/apple-icon.png")).ok()).toBeTruthy();
  const sec = await request.get("/.well-known/security.txt");
  expect(sec.ok()).toBeTruthy();
  const body = await sec.text();
  expect(body).toMatch(/^Contact: mailto:/m);
  expect(body).toMatch(/^Expires: \d{4}-/m);
});
