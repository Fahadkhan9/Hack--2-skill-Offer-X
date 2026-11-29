import { expect, test } from "@playwright/test";
import { ACCOUNTS, expectAccessible, login } from "./helpers";

test.describe("accessibility (axe, WCAG 2.1 AA)", () => {
  for (const path of ["/", "/verify", "/login", "/register", "/register?type=organization"]) {
    test(`public page ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectAccessible(page);
    });
  }

  test("candidate pages", async ({ page }) => {
    await login(page, ACCOUNTS.riya);
    for (const path of ["/candidate", "/candidate/offers/new", "/candidate/consent", "/insights", "/reports/new", "/notifications"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
  });

  test("HR pages", async ({ page }) => {
    await login(page, ACCOUNTS.acmeHr);
    for (const path of ["/hr", "/hr/offers/new", "/review", "/hr/lookup", "/hr/organization"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
  });

  test("admin and coordinator pages", async ({ page }) => {
    await login(page, ACCOUNTS.admin);
    for (const path of ["/admin", "/admin/organizations", "/admin/reports", "/admin/appeals", "/admin/blacklist", "/admin/audit"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
    await login(page, ACCOUNTS.coordinator);
    await page.goto("/coordinator");
    await expectAccessible(page);
  });

  test("keyboard users can skip to the main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#main$/);
  });
});
