import { describe, expect, it } from "vitest";
import { normalizeCompanyName } from "@/server/domain/duplicate-detection";
import { combineRiskScore, compareClaimWithDocument, evaluateFraudRules, riskLevel, type OfferFacts } from "@/server/domain/fraud-rules";

const genuine: OfferFacts = {
  companyName: "Acme Technologies",
  ctc: 1_800_000,
  fixedPay: 1_600_000,
  variablePay: 200_000,
  joiningDate: new Date("2027-07-01"),
  contactDomain: "acme.example.com",
  companyVerifiedOnPlatform: true,
  registeredDomain: "acme.example.com",
  letterText: "We are pleased to offer you the role of Software Engineer.",
};
const codes = (facts: OfferFacts) => evaluateFraudRules(facts, new Date("2026-11-29")).map((f) => f.code);

describe("rule-based fraud checks", () => {
  it("finds nothing wrong with a consistent letter from a verified company", () => {
    expect(codes(genuine)).toEqual([]);
  });

  it("flags compensation that does not add up", () => {
    expect(codes({ ...genuine, variablePay: 900_000 })).toContain("CTC_MISMATCH");
  });

  it("flags free e-mail domains and domain mismatches", () => {
    expect(codes({ ...genuine, contactDomain: "gmail.com" })).toContain("FREE_MAIL_DOMAIN");
    expect(codes({ ...genuine, contactDomain: "acme-careers.co" })).toContain("DOMAIN_MISMATCH");
  });

  it("flags payment-request scam language", () => {
    expect(codes({ ...genuine, letterText: "Kindly pay the refundable security deposit via UPI" })).toContain("PAYMENT_REQUEST_LANGUAGE");
  });

  it("flags companies that are not verified on the platform", () => {
    expect(codes({ ...genuine, companyVerifiedOnPlatform: false, registeredDomain: null })).toContain("UNVERIFIED_COMPANY");
  });
});

describe("claimed vs. document comparison (incorrect salary claims)", () => {
  const claimed = { companyName: "Acme Technologies", ctc: 2_500_000, fixedPay: 2_300_000, variablePay: 200_000 };

  it("flags inflated compensation", () => {
    const flags = compareClaimWithDocument(claimed, { companyName: "Acme", ctc: 1_800_000, fixedPay: 1_600_000, variablePay: 200_000 }, normalizeCompanyName);
    expect(flags.map((f) => f.code)).toEqual(["CLAIM_MISMATCH"]);
    expect(flags[0].message).toContain("ctc");
  });

  it("flags a different company on the letter", () => {
    const flags = compareClaimWithDocument(claimed, { companyName: "Shady Corp", ctc: null, fixedPay: null, variablePay: null }, normalizeCompanyName);
    expect(flags.map((f) => f.code)).toEqual(["COMPANY_MISMATCH"]);
  });

  it("tolerates small rounding differences and missing values", () => {
    expect(compareClaimWithDocument(claimed, { companyName: null, ctc: 2_510_000, fixedPay: null, variablePay: null }, normalizeCompanyName)).toEqual([]);
  });
});

describe("risk scoring", () => {
  it("is zero with no signals", () => {
    expect(combineRiskScore([])).toBe(0);
  });

  it("caps at 100", () => {
    const high = { code: "X", severity: "HIGH" as const, message: "" };
    expect(combineRiskScore([high, high, high, high])).toBe(100);
  });

  it("does not let a low AI score mask strong rule signals", () => {
    const flags = [{ code: "FREE_MAIL_DOMAIN", severity: "HIGH" as const, message: "" }];
    expect(combineRiskScore(flags, 0)).toBeGreaterThanOrEqual(36);
    expect(combineRiskScore([], 90)).toBe(72);
  });

  it("maps scores to levels", () => {
    expect(riskLevel(10)).toBe("LOW");
    expect(riskLevel(45)).toBe("MEDIUM");
    expect(riskLevel(80)).toBe("HIGH");
  });
});
