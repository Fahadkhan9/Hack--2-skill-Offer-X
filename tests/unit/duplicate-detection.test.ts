import { describe, expect, it } from "vitest";
import {
  findNearDuplicate,
  normalizeCompanyName,
  offerFingerprint,
  sha256Hex,
  textSimilarity,
} from "@/server/domain/duplicate-detection";

const base = { candidateId: "cand_1", companyName: "Acme Technologies Pvt. Ltd.", roleTitle: "Software Engineer", ctc: 1_800_000, joiningDate: new Date("2027-07-01") };

describe("company name normalization", () => {
  it("ignores case, punctuation and legal suffixes", () => {
    expect(normalizeCompanyName("ACME Technologies Pvt. Ltd.")).toBe("acme");
    expect(normalizeCompanyName("acme")).toBe("acme");
    expect(normalizeCompanyName("Nimbus Analytics Private Limited")).toBe("nimbus analytics");
  });
});

describe("offer fingerprint", () => {
  it("is stable across cosmetic differences", () => {
    const a = offerFingerprint(base);
    const b = offerFingerprint({ ...base, companyName: "acme technologies", roleTitle: "software   engineer!", joiningDate: new Date("2027-07-20") });
    expect(a).toBe(b);
  });

  it("changes when a material term changes", () => {
    const a = offerFingerprint(base);
    expect(offerFingerprint({ ...base, ctc: 1_900_000 })).not.toBe(a);
    expect(offerFingerprint({ ...base, candidateId: "cand_2" })).not.toBe(a);
    expect(offerFingerprint({ ...base, joiningDate: new Date("2027-08-01") })).not.toBe(a);
  });

  it("is a 64-char hex SHA-256 digest", () => {
    expect(offerFingerprint(base)).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("file hashing", () => {
  it("produces identical hashes for identical bytes", () => {
    const bytes = new TextEncoder().encode("%PDF-1.7 offer");
    expect(sha256Hex(bytes)).toBe(sha256Hex(new Uint8Array(bytes)));
    expect(sha256Hex(bytes)).not.toBe(sha256Hex(new TextEncoder().encode("%PDF-1.7 offer!")));
  });
});

describe("text similarity", () => {
  const letter =
    "We are pleased to offer you the position of Software Engineer at Acme Technologies with an annual CTC of 18 lakh rupees effective from July 2027";

  it("is 1 for identical text and 0 for unrelated text", () => {
    expect(textSimilarity(letter, letter)).toBe(1);
    expect(textSimilarity(letter, "Completely different content about weather and cricket matches today")).toBe(0);
  });

  it("detects a copied letter with only the name swapped", () => {
    const copied = `Dear Riya, ${letter}`;
    const original = `Dear Kabir, ${letter}`;
    expect(textSimilarity(copied, original)).toBeGreaterThan(0.8);
  });

  it("returns the most similar candidate above the threshold", () => {
    const match = findNearDuplicate(letter, [
      { offerId: "unrelated", text: "Internship offer for marketing role in Pune with stipend" },
      { offerId: "copy", text: letter },
    ]);
    expect(match).toEqual({ kind: "TEXT_SIMILARITY", offerId: "copy", similarity: 1 });
  });

  it("returns null when nothing is similar enough", () => {
    expect(findNearDuplicate(letter, [{ offerId: "x", text: "short note" }])).toBeNull();
  });
});
