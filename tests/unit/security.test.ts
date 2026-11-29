import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canViewOffer, canReviewOffer, canUpdateLifecycle, maskName, type Viewer } from "@/server/domain/access";
import { generatePublicOfferId, isValidPublicOfferId } from "@/server/domain/public-id";
import { decryptDocument, encryptDocument } from "@/server/security/document-cipher";
import { MAX_UPLOAD_BYTES, sanitizeFileName, validateUpload } from "@/server/security/file-validation";
import { signOffer, verifyOfferSignature } from "@/server/security/offer-signature";
import { RateLimiter } from "@/server/security/rate-limit";
import { createSessionToken, readSessionToken } from "@/server/auth/session-token";

describe("document encryption (AES-256-GCM)", () => {
  const key = randomBytes(32);
  const plaintext = new TextEncoder().encode("%PDF-1.7 confidential offer letter");

  it("round-trips", () => {
    const blob = encryptDocument(plaintext, key);
    expect(Buffer.from(blob.ciphertext).includes(Buffer.from("confidential"))).toBe(false);
    expect(new Uint8Array(decryptDocument(blob, key))).toEqual(plaintext);
  });

  it("uses a fresh IV per document", () => {
    expect(encryptDocument(plaintext, key).iv).not.toEqual(encryptDocument(plaintext, key).iv);
  });

  it("rejects tampered ciphertext and wrong keys", () => {
    const blob = encryptDocument(plaintext, key);
    const tampered = { ...blob, ciphertext: blob.ciphertext.map((b, i) => (i === 0 ? b ^ 1 : b)) };
    expect(() => decryptDocument(tampered, key)).toThrow();
    expect(() => decryptDocument(blob, randomBytes(32))).toThrow();
  });
});

describe("offer signatures", () => {
  const terms = { publicId: "OT-2026-ABCDEFGH", organizationId: "org", candidateId: "cand", roleTitle: "SDE", ctc: 100, fixedPay: 80, variablePay: 20 };
  const secret = "x".repeat(48);

  it("verifies untouched terms", () => {
    expect(verifyOfferSignature(terms, signOffer(terms, secret), secret)).toBe(true);
  });

  it("fails when any term changes or the secret differs", () => {
    const signature = signOffer(terms, secret);
    expect(verifyOfferSignature({ ...terms, ctc: 1000 }, signature, secret)).toBe(false);
    expect(verifyOfferSignature(terms, signature, "y".repeat(48))).toBe(false);
    expect(verifyOfferSignature(terms, "garbage", secret)).toBe(false);
  });
});

describe("upload validation", () => {
  it("accepts real PDF, PNG and JPEG signatures", () => {
    expect(validateUpload(new TextEncoder().encode("%PDF-1.4 ..."))).toEqual({ ok: true, mimeType: "application/pdf" });
    expect(validateUpload(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toEqual({ ok: true, mimeType: "image/png" });
    expect(validateUpload(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toEqual({ ok: true, mimeType: "image/jpeg" });
  });

  it("rejects disguised, empty and oversized files", () => {
    expect(validateUpload(new TextEncoder().encode("MZ\x90 executable")).ok).toBe(false);
    expect(validateUpload(new Uint8Array()).ok).toBe(false);
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    expect(validateUpload(big).ok).toBe(false);
  });

  it("sanitizes file names", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName('offer"<script>.pdf')).toBe("offer_script_.pdf");
  });
});

describe("rate limiter", () => {
  it("blocks after the limit and resets after the window", () => {
    let time = 0;
    const limiter = new RateLimiter(2, 1000, () => time);
    expect(limiter.check("ip").allowed).toBe(true);
    expect(limiter.check("ip").allowed).toBe(true);
    expect(limiter.check("ip")).toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(limiter.check("other").allowed).toBe(true);
    time = 1001;
    expect(limiter.check("ip").allowed).toBe(true);
  });
});

describe("session tokens", () => {
  const secret = "s".repeat(48);

  it("round-trips and rejects forged tokens", async () => {
    const token = await createSessionToken({ userId: "u1", role: "HR" }, secret);
    expect(await readSessionToken(token, secret)).toEqual({ userId: "u1", role: "HR" });
    expect(await readSessionToken(token, "t".repeat(48))).toBeNull();
    expect(await readSessionToken(`${token}x`, secret)).toBeNull();
    expect(await readSessionToken(undefined, secret)).toBeNull();
  });
});

describe("object-level authorization", () => {
  const offer = { candidateId: "cand", organizationId: "acme" };
  const candidate: Viewer = { id: "cand", role: "CANDIDATE", organizationId: null };
  const otherCandidate: Viewer = { id: "other", role: "CANDIDATE", organizationId: null };
  const acmeHr: Viewer = { id: "hr", role: "HR", organizationId: "acme", organizationVerified: true };
  const otherHr: Viewer = { id: "hr2", role: "HR", organizationId: "nimbus", organizationVerified: true };
  const unverifiedHr: Viewer = { ...acmeHr, organizationVerified: false };
  const coordinator: Viewer = { id: "c", role: "COORDINATOR", organizationId: null };

  it("only the owner, the issuing organization and admins can view an offer", () => {
    expect(canViewOffer(candidate, offer)).toBe(true);
    expect(canViewOffer(acmeHr, offer)).toBe(true);
    expect(canViewOffer({ id: "a", role: "ADMIN", organizationId: null }, offer)).toBe(true);
    expect(canViewOffer(otherCandidate, offer)).toBe(false);
    expect(canViewOffer(otherHr, offer)).toBe(false);
    expect(canViewOffer(coordinator, offer)).toBe(false);
  });

  it("requires a verified organization to review", () => {
    expect(canReviewOffer(acmeHr, offer)).toBe(true);
    expect(canReviewOffer(unverifiedHr, offer)).toBe(false);
    expect(canReviewOffer(candidate, offer)).toBe(false);
  });

  it("lets only the parties to the offer change its lifecycle", () => {
    expect(canUpdateLifecycle(candidate, offer)).toBe(true);
    expect(canUpdateLifecycle(acmeHr, offer)).toBe(true);
    expect(canUpdateLifecycle(otherHr, offer)).toBe(false);
    expect(canUpdateLifecycle({ id: "a", role: "ADMIN", organizationId: null }, offer)).toBe(false);
  });

  it("masks names on the public verification page", () => {
    expect(maskName("Riya Sharma")).toBe("R*** S*****");
  });
});

describe("public offer IDs", () => {
  it("are well-formed and unique", () => {
    const ids = new Set(Array.from({ length: 500 }, () => generatePublicOfferId(new Date("2026-01-01"))));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(isValidPublicOfferId(id)).toBe(true);
    expect(isValidPublicOfferId("OT-2026-0000000O")).toBe(false);
    expect(isValidPublicOfferId("' OR 1=1 --")).toBe(false);
  });
});
