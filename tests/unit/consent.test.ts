import { describe, expect, it } from "vitest";
import { discloseOffers, isConsentActive, redactOffer, type DisclosableOffer } from "@/server/domain/consent";

const offer: DisclosableOffer = {
  publicId: "OT-2026-ABCDEFGH",
  companyName: "Acme",
  roleTitle: "Software Engineer",
  ctc: 1_800_000,
  fixedPay: 1_600_000,
  variablePay: 200_000,
  status: "ACCEPTED",
  verificationStatus: "VERIFIED",
};
const now = new Date("2026-11-29T12:00:00Z");

describe("consent validity", () => {
  it("is inactive when missing, revoked, expired or empty", () => {
    expect(isConsentActive(null, now)).toBe(false);
    expect(isConsentActive({ fields: ["CTC"], expiresAt: null, revokedAt: new Date("2026-11-01") }, now)).toBe(false);
    expect(isConsentActive({ fields: ["CTC"], expiresAt: new Date("2026-11-28"), revokedAt: null }, now)).toBe(false);
    expect(isConsentActive({ fields: [], expiresAt: null, revokedAt: null }, now)).toBe(false);
  });

  it("is active when granted, unexpired and non-empty", () => {
    expect(isConsentActive({ fields: ["CTC"], expiresAt: new Date("2026-12-31"), revokedAt: null }, now)).toBe(true);
    expect(isConsentActive({ fields: ["CTC"], expiresAt: null, revokedAt: null }, now)).toBe(true);
  });
});

describe("field-level redaction", () => {
  it("exposes only the consented fields", () => {
    const view = redactOffer(offer, ["CTC"]);
    expect(view).toEqual({ publicId: offer.publicId, verificationStatus: "VERIFIED", ctc: 1_800_000 });
    expect(view).not.toHaveProperty("fixedPay");
    expect(view).not.toHaveProperty("companyName");
  });

  it("exposes company, role and status together when allowed", () => {
    const view = redactOffer(offer, ["COMPANY_ROLE", "STATUS"]);
    expect(view.companyName).toBe("Acme");
    expect(view.roleTitle).toBe("Software Engineer");
    expect(view.status).toBe("ACCEPTED");
    expect(view.ctc).toBeUndefined();
  });
});

describe("disclosure to an organization", () => {
  const pending: DisclosableOffer = { ...offer, publicId: "OT-2026-PENDINGX", verificationStatus: "PENDING_VERIFICATION" };

  it("discloses nothing without active consent", () => {
    expect(discloseOffers([offer], null, now)).toEqual({ consented: false, offers: [] });
  });

  it("only ever discloses verified offers", () => {
    const result = discloseOffers([offer, pending], { fields: ["CTC"], expiresAt: null, revokedAt: null }, now);
    expect(result.consented).toBe(true);
    expect(result.offers.map((o) => o.publicId)).toEqual([offer.publicId]);
  });
});
