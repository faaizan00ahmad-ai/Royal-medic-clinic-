import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** axe (WCAG 2.2 AA tags) on public pages and the first booking steps (NFR-02). */

// Entrance animations fade text in; axe would measure contrast mid-fade. Reduced motion shows the
// final, static colours, which is what this check is about.
test.use({ reducedMotion: "reduce" });
const PAGES = [
  "/",
  "/services",
  "/services/gp-consultation",
  "/prices",
  "/faqs",
  "/contact",
  "/about",
  "/privacy",
  "/book",
  "/book?route=web",
];

for (const path of PAGES) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  });
}

test("booking time step has no serious accessibility violations", async ({ page }) => {
  await page.goto("/book?service=gp-consultation&route=web");
  await expect(page.getByRole("heading", { name: "Pick a time" })).toBeVisible();
  const slot = page.locator(".slots .slot").first();
  for (let i = 0; i < 6; i++) {
    await expect(page.getByText("Loading free times…")).toHaveCount(0, { timeout: 20_000 });
    if (await slot.count()) break;
    await page.getByRole("button", { name: "Later ›" }).click(); // holiday closures
  }
  await expect(slot).toBeVisible({ timeout: 20_000 });
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id),
  ).toEqual([]);
});
