import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const DEMO_PASSWORD = "Demo@12345";

export const ACCOUNTS = {
  admin: "admin@offertrust.example.com",
  coordinator: "coordinator@college.example.com",
  acmeHr: "hr@acme.example.com",
  nimbusHr: "hr@nimbus.example.com",
  riya: "riya@student.example.com",
  kabir: "kabir@student.example.com",
} as const;

export async function login(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/** Fails the test on any WCAG 2.1 A/AA violation detected by axe-core. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length} node(s)) → ${v.nodes[0]?.target.join(" ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}
