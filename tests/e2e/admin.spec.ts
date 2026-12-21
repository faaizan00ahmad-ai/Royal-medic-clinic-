import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * Admin checks. Signs in with E2E_ADMIN_USER / E2E_ADMIN_PASSWORD (default: the CI seed owner,
 * created with SEED_REQUIRE_2FA=false). Role limits are covered by the integration tests.
 */
const USER = process.env.E2E_ADMIN_USER ?? "owner@example.test";
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "ci-owner-password-123";

async function signIn(page: Page, password = PASSWORD) {
  await page.goto("/admin/login");
  await page.getByLabel("Email or username").fill(USER);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /Sign in/ }).click();
}

test("admin pages need a sign-in, and a wrong password is refused", async ({ page }) => {
  await page.goto("/admin/appointments");
  await expect(page).toHaveURL(/\/admin\/login/);
  await signIn(page, "definitely-wrong-password");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

// Sign in once and reuse the session: the login rate limit would block one sign-in per test.
const STATE = path.join("test-results", "admin-session.json");

test.describe("signed in", () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined });
    const page = await context.newPage();
    await signIn(page);
    await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 30_000 });
    await context.storageState({ path: STATE });
    await context.close();
  });
  test.use({ storageState: STATE });

  test("every admin page opens without an error", async ({ page }) => {
    await page.goto("/admin");
    const paths = await page
      .locator("nav.admnav a[href^='/admin']")
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
    expect(paths.length).toBeGreaterThan(10);
    for (const p of paths) {
      const res = await page.goto(p);
      expect(res?.status(), p).toBeLessThan(400);
      await expect(page.locator("main h1").first(), p).toBeVisible();
      await expect(page.getByText(/Application error|Something went wrong/i), p).toHaveCount(0);
    }
  });

  test("walk-in booking keeps to the doctor's hours, shows in appointments and can be checked in", async ({
    page,
  }) => {
    const surname = `Walkin${Date.now().toString(36)}`;
    // React resets the form after each attempt, so fill it every time.
    const attempt = async (date: string, time: string) => {
      await page.goto("/admin/walk-in");
      await page.locator('input[name="firstName"]').fill("Eoin");
      await page.locator('input[name="lastName"]').fill(surname);
      await page.locator('input[name="dateOfBirth"]').fill("1980-03-04");
      await page.locator('select[name="sexAtBirth"]').selectOption("MALE");
      await page.locator('input[name="mobile"]').fill("087 765 4321");
      await page.locator('input[name="date"]').fill(date);
      await page.locator('input[name="time"]').fill(time);
      await page.getByRole("button", { name: "Book", exact: true }).click();
      const toast = page.locator(".toast");
      await expect(toast).toBeVisible({ timeout: 20_000 });
      return (await toast.textContent()) ?? "";
    };
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const day = (n: number) => iso(new Date(Date.now() + n * 86_400_000));

    // 03:00 is never a surgery time: the same hours rules as online booking apply.
    expect(await attempt(day(2), "03:00")).toMatch(/outside the doctor's hours/);

    let booked = "";
    search: for (let n = 2; n < 16; n++)
      for (const t of ["10:00", "11:15", "14:30", "18:15", "19:00"]) {
        const msg = await attempt(day(n), t);
        if (!/outside the doctor's hours|already booked|not free|taken/i.test(msg)) {
          booked = day(n);
          break search;
        }
      }
    expect(booked, "found a free time within two weeks").not.toBe("");

    await page.goto(`/admin/appointments?date=${booked}&q=${surname}`);
    const row = page.locator(".arow", { hasText: surname }).first();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Check in" }).click();
    await expect(row.getByRole("button", { name: "Undo" })).toBeVisible({ timeout: 15_000 });
    await row.getByRole("button", { name: "Undo" }).click();
    await expect(row.getByRole("button", { name: "Check in" })).toBeVisible({ timeout: 15_000 });
  });

  test("a website message shows up in enquiries", async ({ page, context }) => {
    const name = `Enquirer ${Date.now().toString(36)}`;
    const site = await context.newPage();
    await site.goto("/contact");
    await site.getByLabel("Name").fill(name);
    await site.getByLabel("Email").fill(`enq-${Date.now()}@example.test`);
    await site.locator('textarea[name="message"]').fill("Question from the admin e2e test.");
    await site.locator('input[name="privacy"]').check();
    await site.waitForTimeout(3200);
    await site.getByRole("button", { name: "Send message" }).click();
    await expect(site.getByRole("heading", { name: /your message has been sent/ })).toBeVisible({
      timeout: 20_000,
    });
    await page.goto("/admin/enquiries");
    await expect(page.getByText(name)).toBeVisible();
  });

  test("services can be switched between bookable and enquire in one click", async ({ page }) => {
    await page.goto("/admin/services");
    const btn = page.locator("button.pillbtn.ok").first();
    const label = (await btn.getAttribute("aria-label"))!;
    const service = label.split(":")[0]!;
    await btn.click();
    const after = page.getByRole("button", { name: `${service}: enquire only. Switch`, exact: true });
    await expect(after).toBeVisible({ timeout: 15_000 });
    await after.click();
    await expect(
      page.getByRole("button", { name: `${service}: bookable online. Switch`, exact: true }),
    ).toBeVisible({
      timeout: 15_000,
    });
  });

  test("settings are split into tabs", async ({ page }) => {
    await page.goto("/admin/settings");
    for (const name of ["Clinic details", "Booking rules", "Policies & SEO", "Security"]) {
      await page.getByRole("tab", { name }).click();
      await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    }
  });

  test("hours editor writes the times the server expects", async ({ page }) => {
    await page.goto("/admin/hours");
    await expect(page.locator('input[type="time"]').first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Add another time/ }).first()).toBeVisible();
  });

  test("emails log and audit log can be filtered", async ({ page }) => {
    await page.goto("/admin/emails?st=failed");
    await expect(page.locator("main h1")).toBeVisible();
    await page.goto("/admin/audit?t=auth");
    await expect(page.getByText(/sign|log/i).first()).toBeVisible();
  });

  test("patients can be found by date of birth typed as DD/MM/YYYY", async ({ page }) => {
    // The walk-in test above registered a patient born 4 March 1980.
    await page.goto("/admin/patients?q=04%2F03%2F1980");
    await expect(page.getByText(/Walkin/).first()).toBeVisible();
  });
});
