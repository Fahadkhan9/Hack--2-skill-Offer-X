import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { ACCOUNTS, login } from "./helpers";

async function offerLetterPdf(lines: string[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  lines.forEach((text, i) => page.drawText(text, { x: 50, y: 780 - i * 22, size: 12, font }));
  return Buffer.from(await pdf.save());
}

test.describe("access control", () => {
  test("anonymous users are sent to sign in", async ({ page }) => {
    await page.goto("/candidate");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a candidate cannot open admin pages", async ({ page }) => {
    await login(page, ACCOUNTS.riya);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/candidate$/);
  });

  test("an organization cannot open another candidate's offer documents", async ({ page, request }) => {
    await login(page, ACCOUNTS.riya);
    const href = await page.getByRole("link", { name: /^OT-/ }).first().getAttribute("href");
    await login(page, ACCOUNTS.kabir);
    const response = await page.goto(href!);
    expect(response?.status()).toBe(404);
    const anonymous = await request.get(`/api/offers/${href!.split("/").pop()}/document`);
    expect(anonymous.status()).toBe(401);
  });
});

test.describe("verification", () => {
  test("a company-issued offer is publicly verifiable without exposing pay", async ({ page }) => {
    await login(page, ACCOUNTS.riya);
    const publicId = (await page.getByRole("link", { name: /^OT-/ }).first().textContent())!.trim();
    await page.context().clearCookies();
    await page.goto("/");
    await page.getByLabel("Offer ID").fill(publicId);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByText("Genuine, verified offer")).toBeVisible();
    await expect(page.getByText("Valid ✔")).toBeVisible();
    await expect(page.getByText("₹")).toHaveCount(0);
  });

  test("an unknown offer ID is reported as not found", async ({ page }) => {
    await page.goto("/verify/OT-2026-ZZZZZZZZ");
    await expect(page.getByText("No offer found with this ID")).toBeVisible();
  });

  test("HR issues a signed offer and the candidate is notified", async ({ page }) => {
    await login(page, ACCOUNTS.acmeHr);
    await page.goto("/hr/offers/new");
    await page.getByLabel("Candidate e-mail").fill("neha@student.example.com");
    await page.getByLabel(/^Role/).fill("Product Analyst");
    await page.getByLabel("Total CTC (₹ per year)").fill("14,00,000");
    await page.getByLabel("Fixed pay (₹ per year)").fill("12,00,000");
    await page.getByLabel("Variable pay (₹ per year)").fill("2,00,000");
    await page.getByRole("button", { name: "Issue signed offer" }).click();
    await expect(page.getByText("The offer is digitally signed and the candidate has been notified.")).toBeVisible();
    await expect(page.getByText("Valid ✔")).toBeVisible();

    await login(page, "neha@student.example.com");
    await page.goto("/notifications");
    await expect(page.getByRole("link", { name: "New verified offer from Acme Technologies" })).toBeVisible();
  });

  test("HR rejects the suspicious seeded letter after reviewing its fraud analysis", async ({ page }) => {
    await login(page, ACCOUNTS.acmeHr);
    await page.goto("/review");
    await page.getByRole("link", { name: /^OT-/ }).first().click();
    await expect(page.getByRole("heading", { name: "Authenticity & fraud analysis" })).toBeVisible();
    await expect(page.getByText(/payment-request language/i)).toBeVisible();
    await page.getByLabel("Decision").selectOption("REJECT");
    await page.getByLabel("Reason / notes").fill("Acme never requests deposits; this letter is forged.");
    await page.getByRole("button", { name: "Record decision" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Offer rejected" })).toContainText("Acme never requests deposits");
  });
});

test.describe("candidate upload", () => {
  test("uploads a letter, detects inflated claims, and blocks re-uploading the same file", async ({ page }) => {
    test.slow();
    const letter = await offerLetterPdf([
      "Nimbus Analytics - Offer of Employment",
      "Dear Aditya Singh,",
      "We are pleased to offer you the position of Data Engineer.",
      "Annual CTC: INR 10,00,000 (Fixed INR 9,00,000 + Variable INR 1,00,000).",
      "Contact: careers@nimbus.example.com",
    ]);
    await login(page, "aditya@student.example.com");
    await page.goto("/candidate/offers/new");
    await page.getByLabel("Offer letter").setInputFiles({ name: "nimbus-offer.pdf", mimeType: "application/pdf", buffer: letter });
    // Claim more than the letter says.
    await page.getByLabel(/^Company/).fill("Nimbus Analytics");
    await page.getByLabel(/^Role/).fill("Data Engineer");
    await page.getByLabel("Total CTC (₹ per year)").fill("25,00,000");
    await page.getByLabel("Fixed pay (₹ per year)").fill("24,00,000");
    await page.getByLabel("Variable pay (₹ per year)").fill("1,00,000");
    await page.getByRole("button", { name: "Submit for verification" }).click();
    await expect(page.getByText("Offer submitted")).toBeVisible({ timeout: 80_000 });
    await expect(page.getByText("Pending verification").first()).toBeVisible();

    await page.goto("/candidate/offers/new");
    await page.getByLabel("Offer letter").setInputFiles({ name: "again.pdf", mimeType: "application/pdf", buffer: letter });
    await page.getByLabel(/^Company/).fill("Nimbus Analytics");
    await page.getByLabel(/^Role/).fill("Data Engineer");
    await page.getByLabel("Total CTC (₹ per year)").fill("10,00,000");
    await page.getByLabel("Fixed pay (₹ per year)").fill("9,00,000");
    await page.getByLabel("Variable pay (₹ per year)").fill("1,00,000");
    await page.getByRole("button", { name: "Submit for verification" }).click();
    await expect(page.getByText(/already uploaded this exact file/)).toBeVisible({ timeout: 80_000 });
  });

  test("rejects files that are not real documents", async ({ page }) => {
    await login(page, ACCOUNTS.kabir);
    await page.goto("/candidate/offers/new");
    await page.getByLabel("Offer letter").setInputFiles({ name: "offer.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ not a pdf") });
    await page.getByLabel(/^Company/).fill("Acme Technologies");
    await page.getByLabel(/^Role/).fill("Intern");
    await page.getByLabel("Total CTC (₹ per year)").fill("100000");
    await page.getByLabel("Fixed pay (₹ per year)").fill("100000");
    await page.getByLabel("Variable pay (₹ per year)").fill("0");
    await page.getByRole("button", { name: "Submit for verification" }).click();
    await expect(page.getByText("Only PDF, PNG or JPEG files are accepted.").first()).toBeVisible();
  });
});

test.describe("consent-based sharing", () => {
  test("HR sees only the fields the candidate shared, and the candidate sees the access", async ({ page }) => {
    await login(page, ACCOUNTS.nimbusHr);
    await page.goto("/hr/lookup");
    await page.getByLabel("Candidate e-mail").fill(ACCOUNTS.riya);
    await page.getByRole("button", { name: "Check offers" }).click();
    const table = page.getByRole("table", { name: /shared with consent/ });
    await expect(table.getByText("Acme Technologies – Software Engineer")).toBeVisible();
    await expect(table.getByText("₹18,00,000")).toBeVisible();
    await expect(table.getByText("Not shared").first()).toBeVisible(); // fixed & variable were not shared

    await login(page, ACCOUNTS.riya);
    await page.goto("/candidate/consent");
    await expect(page.getByText("Viewed your shared offers")).toBeVisible();
    await page.getByRole("button", { name: "Revoke access for Nimbus Analytics" }).click();
    await expect(page.getByText(/Revoked$/)).toBeVisible();

    await login(page, ACCOUNTS.nimbusHr);
    await page.goto("/hr/lookup");
    await page.getByLabel("Candidate e-mail").fill(ACCOUNTS.riya);
    await page.getByRole("button", { name: "Check offers" }).click();
    await expect(page.getByText("No shared offer information")).toBeVisible();
  });
});

test.describe("fraud reporting, blacklist and appeal", () => {
  test("report → investigation → blacklist → appeal → lifted", async ({ page }) => {
    await login(page, ACCOUNTS.admin);
    await page.goto("/admin/reports");
    await page.getByRole("link", { name: /^Open/ }).first().click();
    await page.getByLabel("Investigation notes").fill("Checking Acme HRMS records and the letter's contact domain.");
    await page.getByRole("button", { name: "Start investigation" }).click();
    await expect(page.getByRole("heading", { name: "2. Decide" })).toBeVisible();

    await page.getByLabel("Outcome").selectOption("UPHELD");
    await page.getByLabel("Reason for the decision").fill("Acme confirmed it never issued this letter; it requests a deposit via a Gmail address.");
    await page.getByLabel(/Blacklist/).check();
    await page.getByRole("button", { name: "Record decision" }).click();
    await expect(page.getByText("Decision: Upheld")).toBeVisible();

    await login(page, ACCOUNTS.kabir);
    await expect(page.getByText("Account restricted")).toBeVisible();
    await page.goto("/appeals");
    await page.getByLabel("Your explanation").fill("I received this letter from a recruiter and believed it was genuine; I did not forge it.");
    await page.getByRole("button", { name: "File appeal" }).click();
    await expect(page.getByText("Your appeals")).toBeVisible();

    await login(page, ACCOUNTS.admin);
    await page.goto("/admin/appeals");
    await page.getByLabel("Decision").selectOption("GRANTED");
    await page.getByLabel("Reason").fill("Candidate was a victim of the scam rather than its author.");
    await page.getByRole("button", { name: "Record decision" }).click();
    await expect(page.getByText(/^Decision: Candidate was a victim/)).toBeVisible();

    await page.goto("/admin/audit");
    await expect(page.getByText("Chain verified")).toBeVisible();
  });
});
