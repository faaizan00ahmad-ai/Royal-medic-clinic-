import { expect, test, type Page } from "@playwright/test";

/**
 * LIVE MODE (free Vercel + Neon stack, DEMO_MODE off, no Stripe, EMAIL_LOG_ONLY, SITE_NOINDEX):
 * the checks that differ from the demo. See docs/LIVE-SETUP.md and playwright.live.config.ts.
 */

async function pickFirstSlot(page: Page) {
  await expect(page.getByRole("heading", { name: "Pick a time" })).toBeVisible();
  const slot = page.locator(".slots .slot").first();
  // Holiday closures (e.g. Christmas) can leave the first days without free times: page forward.
  for (let i = 0; i < 8; i++) {
    await expect(page.getByText("Loading free times…")).toHaveCount(0, { timeout: 20_000 });
    if (await slot.count()) break;
    await page.getByRole("button", { name: "Later ›" }).click();
  }
  await expect(slot).toBeVisible({ timeout: 20_000 });
  await slot.click();
}

async function fillDetails(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await page.getByLabel("First name").fill("Aoife");
  await page.getByLabel("Surname").fill("Livepatient");
  await page.getByLabel("Day", { exact: true }).fill("15");
  await page.getByLabel("Month", { exact: true }).selectOption("7");
  await page.getByLabel("Year", { exact: true }).fill("1959");
  await page.getByRole("radio", { name: "Female" }).check();
  await page.getByLabel("Mobile number").fill("086 123 4567");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Address line 1").fill("1 Main Street");
  await page.getByLabel("Town or city").fill("Dublin");
  await page.getByLabel("Eircode").fill("D02 X285");
  await page.getByRole("button", { name: "Continue to health questions" }).click();
}

test("no demo parts, and hidden from search engines before launch (SITE_NOINDEX)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".demo-banner")).toHaveCount(0);
  await expect(page.getByText("Demo site:")).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // Through the page (the API request context does not use the browser's host mapping).
  const robots = await (await page.goto("/robots.txt"))!.text();
  expect(robots).toMatch(/Disallow: \/\s/);
});

test("booking: pay at the clinic only (no Stripe), confirmed", async ({ page }) => {
  await page.goto("/book?route=web");
  await expect(page.getByText("TEST MODE")).toHaveCount(0);
  await page.getByRole("radio", { name: /^GP Consultation, 15 minutes/ }).click();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await fillDetails(page, `live-${Date.now()}@example.test`);

  // Questionnaires stay hidden from patients until a doctor approves them.
  await expect(page.getByRole("heading", { name: "Health questions" })).toBeVisible();
  await expect(page.getByText("No questions for this appointment")).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Confirm and pay" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Pay online now/ })).toHaveCount(0);
  await expect(page.getByText("Pay at reception when you arrive")).toBeVisible();
  for (const name of [
    /not for emergencies/,
    /privacy notice/,
    /booking terms/,
    /receive emails about this appointment/,
    /health answers are used/,
  ])
    await page.getByRole("checkbox", { name }).check();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Your appointment is booked" })).toBeVisible({
    timeout: 30_000,
  });
});

test("admin: the owner must set up 2-step verification at first sign-in", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByText(/DEMO/)).toHaveCount(0);
  await page
    .getByLabel(/Email or username|Email/)
    .first()
    .fill(process.env.SEED_OWNER_USERNAME ?? "admin");
  await page.getByLabel("Password", { exact: true }).fill(process.env.SEED_OWNER_PASSWORD ?? "");
  await page.getByRole("button", { name: /Sign in/ }).click();
  await expect(page.getByRole("heading", { name: "2-step verification" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set up 2-step verification" })).toBeVisible();
});
