import { expect, test, type Page } from "@playwright/test";

/**
 * Full patient journey against a seeded local database (mock payments, console email):
 * service -> time (incl. "change time") -> details -> questionnaire (incl. a red-flag
 * answer) -> consents -> pay at clinic / mock card -> confirmation -> manage link.
 */

async function pickFirstSlot(page: Page) {
  await expect(page.getByRole("heading", { name: "Pick a time" })).toBeVisible();
  const slot = page.locator(".slots .slot").first();
  // Holiday closures (e.g. Christmas) can leave the first ten days without free times: page forward.
  for (let i = 0; i < 6; i++) {
    await expect(page.getByText("Loading free times…")).toHaveCount(0, { timeout: 20_000 });
    if (await slot.count()) break;
    await page.getByRole("button", { name: "Later ›" }).click();
  }
  await expect(slot).toBeVisible({ timeout: 20_000 });
  const label = (await slot.textContent())?.trim() ?? "";
  await slot.click();
  return label;
}

async function fillDetails(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Your details" })).toBeVisible();
  await page.getByLabel("First name").fill("Aoife");
  await page.getByLabel("Surname").fill("Testpatient");
  await page.getByLabel("Day", { exact: true }).fill("15");
  await page.getByLabel("Month", { exact: true }).selectOption("7");
  await page.getByLabel("Year", { exact: true }).fill("1959");
  await page.getByRole("radio", { name: "Female" }).check();
  await page.getByLabel("Mobile number").fill("086 123 4567");
  // A common provider typo gets a one-tap suggestion that goes away once the address is right.
  await page.getByLabel("Email address").fill("aoife@gmial.com");
  await expect(page.getByText("Did you mean")).toContainText("aoife@gmail.com");
  await page.getByLabel("Email address").fill(email);
  await expect(page.getByText("Did you mean")).toHaveCount(0);
  await page.getByLabel("Address line 1").fill("1 Main Street");
  await page.getByLabel("Town or city").fill("Waterford");
  await page.getByLabel("Eircode").fill("X91 W68E");
  await page.getByRole("button", { name: "Continue to health questions" }).click();
}

/** Answer every visible required question with neutral answers (several passes for conditional ones). */
async function answerQuestions(page: Page) {
  await expect(page.getByRole("heading", { name: "Health questions" })).toBeVisible();
  // Red flag: ticking an emergency symptom shows a safety message but never blocks.
  const emergency = page.locator("fieldset.q").filter({ hasText: "Do you have any of these right now?" });
  await emergency.locator('input[type="checkbox"]').first().check();
  await expect(emergency.getByRole("alert")).toContainText(/112|999/);
  await emergency.locator('input[type="checkbox"]').last().check(); // "None of these" (exclusive)
  for (let pass = 0; pass < 4; pass++) {
    for (const ta of await page.locator(".qsec textarea:visible, .qsec input[type=text]:visible").all())
      if (!(await ta.inputValue())) await ta.fill("Test answer");
    for (const fs of await page.locator(".qsec fieldset.q:visible").all()) {
      const radios = fs.locator('input[type="radio"]');
      const boxes = fs.locator('input[type="checkbox"]');
      if ((await radios.count()) && !(await fs.locator('input[type="radio"]:checked').count())) {
        const no = fs.getByRole("radio", { name: /^No$/ });
        if (await no.count()) await no.first().check();
        else await fs.locator("label:has(input[type=radio])").first().click();
      } else if ((await boxes.count()) && !(await fs.locator('input[type="checkbox"]:checked').count()))
        await boxes.last().check();
    }
  }
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}

async function consent(page: Page) {
  await expect(page.getByText("15 July 1959")).toBeVisible(); // unambiguous date of birth shown back
  await expect(page.getByRole("heading", { name: "Confirm and pay" })).toBeVisible();
  for (const name of [
    /not for emergencies/,
    /privacy notice/,
    /booking terms/,
    /receive emails about this appointment/,
    /health answers are used/,
  ])
    await page.getByRole("checkbox", { name }).check();
}

test("new patient books (pay at clinic), changes the time on the way, and can manage the booking", async ({
  page,
}) => {
  await page.goto("/book");
  // Two-route chooser: registered patients go to Pippo, new patients book here.
  await expect(page.getByRole("link", { name: /Open Pippo/ })).toHaveAttribute("href", /pippo\.ie/);
  await page.getByRole("link", { name: /Book online here/ }).click();
  await page.waitForURL(/route=web/);
  await page.getByRole("radio", { name: /^GP Consultation, 15 minutes/ }).click();
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".hold")).toContainText("We are holding");

  // "Change time" goes back to the time step and keeps the hold until a new time is chosen.
  await page.getByRole("button", { name: "Change time" }).click();
  await expect(page.getByRole("heading", { name: "Pick a time" })).toBeVisible();
  // Move at least ten days ahead ("Later"), so the booking is outside the online-cancel window whatever
  // the time of day the test runs (tonight's slots cannot be cancelled online).
  const openDays = page.locator(".days .day:not([disabled])");
  for (let i = 0; i < 6; i++) {
    await page.getByRole("button", { name: "Later ›" }).click();
    await expect(page.getByText("Loading free times…")).toHaveCount(0);
    if (await openDays.count()) break;
  }
  await openDays.first().click();
  await page.locator(".slots .slot:not(.sel)").first().click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  await fillDetails(page, `e2e-${Date.now()}@example.test`);
  await answerQuestions(page);
  await consent(page);
  await page.getByRole("radio", { name: /Pay at the clinic/ }).click();
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page.getByRole("heading", { name: "Your appointment is booked" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Reference/)).toBeVisible();
  const manageUrl = page.url().replace(/\?booked=1$/, "");

  // Manage link: change time, then cancel.
  await page.goto(manageUrl);
  await expect(page.getByRole("heading", { name: "Your appointment" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await page.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible({ timeout: 20_000 });
});

test("online payment via the mock checkout confirms the booking", async ({ page }) => {
  await page.goto("/book?service=gp-consultation&route=web");
  await pickFirstSlot(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await fillDetails(page, `e2e-pay-${Date.now()}@example.test`);
  await answerQuestions(page);
  await consent(page);
  await page.getByRole("radio", { name: /Pay online now/ }).click();
  await page.getByRole("button", { name: "Continue to secure payment" }).click();
  await expect(page.getByRole("heading", { name: "Secure payment" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Pay (test)" }).click();
  await expect(page.getByRole("heading", { name: "Your appointment is booked" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/paid online/)).toBeVisible();
});

test("public pages render with no horizontal scroll on a phone @mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of ["/", "/services", "/prices", "/contact", "/book", "/book?route=web"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
