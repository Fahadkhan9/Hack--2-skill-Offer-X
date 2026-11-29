import { describe, expect, it } from "vitest";
import { candidateOfferSchema, consentSchema, formToObject, fraudReportSchema, reviewOfferSchema } from "@/lib/validators";
import { compareToGroup, toWholeNumber } from "@/server/domain/analytics";
import { canFileAppeal, canMoveReport, validateDecisionReason } from "@/server/domain/blacklist";
import { parseOfferAnalysis } from "@/server/ai/offer-analysis";
import { formatInr, formatLpa, humanize } from "@/lib/format";

describe("input validation", () => {
  it("parses Indian-formatted rupee amounts", () => {
    const parsed = candidateOfferSchema.parse({ companyName: "Acme", roleTitle: "SDE", ctc: "18,00,000", fixedPay: "16,00,000", variablePay: "2,00,000" });
    expect(parsed.ctc).toBe(1_800_000);
  });

  it("rejects a breakdown larger than the CTC", () => {
    const result = candidateOfferSchema.safeParse({ companyName: "Acme", roleTitle: "SDE", ctc: "1000000", fixedPay: "1000000", variablePay: "500000" });
    expect(result.success).toBe(false);
  });

  it("requires a reason when rejecting an offer", () => {
    expect(reviewOfferSchema.safeParse({ decision: "REJECT", reason: "" }).success).toBe(false);
    expect(reviewOfferSchema.safeParse({ decision: "VERIFY" }).success).toBe(true);
  });

  it("requires at least one consent field and a supported duration", () => {
    expect(consentSchema.safeParse({ organizationId: "o", fields: [], durationDays: "30" }).success).toBe(false);
    expect(consentSchema.safeParse({ organizationId: "o", fields: ["CTC"], durationDays: "5" }).success).toBe(false);
    expect(consentSchema.safeParse({ organizationId: "o", fields: ["CTC"], durationDays: "0" }).success).toBe(true);
  });

  it("requires the right target for a fraud report", () => {
    const base = { category: "FAKE_OFFER", description: "x".repeat(25), evidence: "y".repeat(15) };
    expect(fraudReportSchema.safeParse({ ...base, target: "OFFER" }).success).toBe(false);
    expect(fraudReportSchema.safeParse({ ...base, target: "OFFER", offerPublicId: "ot-2026-abcdefgh" }).data?.offerPublicId).toBe("OT-2026-ABCDEFGH");
  });

  it("collects checkbox groups into arrays", () => {
    const fd = new FormData();
    fd.append("fields", "CTC");
    fd.append("fields", "FIXED");
    fd.append("organizationId", "org");
    expect(formToObject(fd, ["fields"])).toEqual({ fields: ["CTC", "FIXED"], organizationId: "org" });
    expect(formToObject(new FormData(), ["fields"])).toEqual({ fields: [] });
  });
});

describe("AI output handling", () => {
  it("accepts schema-conforming model output", () => {
    const analysis = parseOfferAnalysis(JSON.stringify({ isOfferLetter: true, companyName: " Acme ", ctc: 1800000, letterText: "...", fraudRiskScore: 12, fraudSignals: [], summary: "ok", joiningDate: "2027-07-01" }));
    expect(analysis?.companyName).toBe("Acme");
    expect(analysis?.joiningDate).toBe("2027-07-01");
    expect(analysis?.fixedPay).toBeNull();
  });

  it("discards malformed or out-of-range output instead of trusting it", () => {
    expect(parseOfferAnalysis("not json")).toBeNull();
    expect(parseOfferAnalysis(JSON.stringify({ isOfferLetter: true, fraudRiskScore: 900 }))).toBeNull();
    expect(parseOfferAnalysis(undefined)).toBeNull();
  });

  it("drops malformed dates", () => {
    const analysis = parseOfferAnalysis(JSON.stringify({ isOfferLetter: true, fraudRiskScore: 0, joiningDate: "next monday" }));
    expect(analysis?.joiningDate).toBeNull();
  });
});

describe("fraud investigation workflow", () => {
  it("requires review before upholding", () => {
    expect(canMoveReport("OPEN", "UPHELD")).toBe(false);
    expect(canMoveReport("OPEN", "UNDER_REVIEW")).toBe(true);
    expect(canMoveReport("UNDER_REVIEW", "UPHELD")).toBe(true);
    expect(canMoveReport("DISMISSED", "UNDER_REVIEW")).toBe(false);
  });

  it("requires a substantive decision reason", () => {
    expect(validateDecisionReason("bad")).not.toBeNull();
    expect(validateDecisionReason("Evidence confirms the letter was forged.")).toBeNull();
  });

  it("allows one pending appeal at a time on active entries", () => {
    expect(canFileAppeal({ active: true }, [])).toBe(true);
    expect(canFileAppeal({ active: true }, [{ status: "PENDING" }])).toBe(false);
    expect(canFileAppeal({ active: true }, [{ status: "DENIED" }])).toBe(true);
    expect(canFileAppeal({ active: false }, [])).toBe(false);
  });
});

describe("analytics helpers", () => {
  it("positions a CTC against an interquartile band", () => {
    const band = { p25Ctc: 1_000_000, p75Ctc: 1_500_000 };
    expect(compareToGroup(900_000, band)).toBe("BELOW");
    expect(compareToGroup(1_200_000, band)).toBe("WITHIN");
    expect(compareToGroup(1_600_000, band)).toBe("ABOVE");
  });

  it("normalizes database numerics", () => {
    expect(toWholeNumber(BigInt(5))).toBe(5);
    expect(toWholeNumber("1650000.4")).toBe(1_650_000);
    expect(toWholeNumber(null)).toBe(0);
  });
});

describe("formatting", () => {
  it("formats rupees the Indian way", () => {
    expect(formatInr(1_800_000)).toBe("₹18,00,000");
    expect(formatLpa(1_800_000)).toBe("18 LPA");
    expect(formatLpa(1_250_000)).toBe("12.5 LPA");
    expect(humanize("PENDING_VERIFICATION")).toBe("Pending verification");
  });
});
