import { createHmac, timingSafeEqual } from "node:crypto";
import { canonicalJson } from "@/server/domain/audit-chain";

/**
 * Digital signature for company-issued offers. The signature binds the offer ID to its
 * key terms, so any change to company, role or compensation invalidates it.
 */

export interface SignedOfferTerms {
  publicId: string;
  organizationId: string;
  candidateId: string;
  roleTitle: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
}

function payload(terms: SignedOfferTerms): string {
  return canonicalJson({
    publicId: terms.publicId,
    organizationId: terms.organizationId,
    candidateId: terms.candidateId,
    roleTitle: terms.roleTitle,
    ctc: terms.ctc,
    fixedPay: terms.fixedPay,
    variablePay: terms.variablePay,
  });
}

export function signOffer(terms: SignedOfferTerms, secret: string): string {
  return createHmac("sha256", secret).update(payload(terms)).digest("base64url");
}

export function verifyOfferSignature(terms: SignedOfferTerms, signature: string, secret: string): boolean {
  const expected = Buffer.from(signOffer(terms, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
