import type { ConsentField, OfferStatus, VerificationStatus } from "@/generated/prisma/enums";

/**
 * Consent-based disclosure: an organization only ever sees the offer fields
 * a candidate explicitly shared with it, and only while the consent is active.
 */

export const CONSENT_FIELDS: { field: ConsentField; label: string; description: string }[] = [
  { field: "COMPANY_ROLE", label: "Company and role", description: "Which company made the offer and for what role" },
  { field: "STATUS", label: "Offer status", description: "Whether you accepted, declined or joined" },
  { field: "CTC", label: "Total CTC", description: "Total annual cost-to-company" },
  { field: "FIXED", label: "Fixed pay", description: "Guaranteed annual fixed component" },
  { field: "VARIABLE", label: "Variable pay", description: "Bonus / performance-linked component" },
];

export interface ConsentRecord {
  fields: ConsentField[];
  expiresAt: Date | null;
  revokedAt: Date | null;
}

export function isConsentActive(consent: ConsentRecord | null | undefined, now: Date = new Date()): boolean {
  if (!consent) return false;
  if (consent.revokedAt) return false;
  if (consent.expiresAt && consent.expiresAt.getTime() <= now.getTime()) return false;
  return consent.fields.length > 0;
}

export interface DisclosableOffer {
  publicId: string;
  companyName: string;
  roleTitle: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  status: OfferStatus;
  verificationStatus: VerificationStatus;
}

/** Fields that are `undefined` were not consented to and must not be shown. */
export interface RedactedOffer {
  publicId: string;
  verificationStatus: VerificationStatus;
  companyName?: string;
  roleTitle?: string;
  status?: OfferStatus;
  ctc?: number;
  fixedPay?: number;
  variablePay?: number;
}

export function redactOffer(offer: DisclosableOffer, fields: readonly ConsentField[]): RedactedOffer {
  const allowed = new Set(fields);
  return {
    publicId: offer.publicId,
    verificationStatus: offer.verificationStatus,
    ...(allowed.has("COMPANY_ROLE") && { companyName: offer.companyName, roleTitle: offer.roleTitle }),
    ...(allowed.has("STATUS") && { status: offer.status }),
    ...(allowed.has("CTC") && { ctc: offer.ctc }),
    ...(allowed.has("FIXED") && { fixedPay: offer.fixedPay }),
    ...(allowed.has("VARIABLE") && { variablePay: offer.variablePay }),
  };
}

/**
 * Builds what an organization may see about a candidate's *other* offers.
 * Only verified offers are disclosed – unverified claims must never influence hiring decisions.
 */
export function discloseOffers(
  offers: DisclosableOffer[],
  consent: ConsentRecord | null,
  now: Date = new Date(),
): { consented: boolean; offers: RedactedOffer[] } {
  if (!isConsentActive(consent, now)) return { consented: false, offers: [] };
  const verified = offers.filter((o) => o.verificationStatus === "VERIFIED");
  return { consented: true, offers: verified.map((o) => redactOffer(o, consent!.fields)) };
}
