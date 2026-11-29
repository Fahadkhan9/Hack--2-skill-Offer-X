import type { OfferStatus, Role, VerificationStatus } from "@/generated/prisma/enums";

/**
 * Offer lifecycle state machine.
 * Candidates respond to an offer; the issuing organization withdraws it or confirms joining.
 */
type Actor = "CANDIDATE" | "ORGANIZATION";

const LIFECYCLE_TRANSITIONS: Record<OfferStatus, Partial<Record<OfferStatus, Actor>>> = {
  OFFERED: { ACCEPTED: "CANDIDATE", DECLINED: "CANDIDATE", WITHDRAWN: "ORGANIZATION" },
  ACCEPTED: { DECLINED: "CANDIDATE", WITHDRAWN: "ORGANIZATION", JOINED: "ORGANIZATION" },
  DECLINED: {},
  WITHDRAWN: {},
  JOINED: {},
};

export function actorForRole(role: Role): Actor | null {
  if (role === "CANDIDATE") return "CANDIDATE";
  if (role === "HR" || role === "COMPANY_ADMIN") return "ORGANIZATION";
  return null;
}

/** Statuses the given actor may move an offer to from its current status. */
export function allowedNextStatuses(current: OfferStatus, role: Role): OfferStatus[] {
  const actor = actorForRole(role);
  if (!actor) return [];
  return (Object.entries(LIFECYCLE_TRANSITIONS[current]) as [OfferStatus, Actor][])
    .filter(([, allowedActor]) => allowedActor === actor)
    .map(([next]) => next);
}

export function canTransition(
  current: OfferStatus,
  next: OfferStatus,
  role: Role,
  verification: VerificationStatus,
): boolean {
  // Rejected or expired offers are frozen; their lifecycle can no longer change.
  if (verification === "REJECTED" || verification === "EXPIRED") return false;
  return allowedNextStatuses(current, role).includes(next);
}

/** Only pending offers can be verified or rejected. */
export function canReview(verification: VerificationStatus): boolean {
  return verification === "PENDING_VERIFICATION";
}

/**
 * An offer whose acceptance deadline passed while it was still only "Offered"
 * (never accepted) is expired. Accepted/joined offers are historical facts and do not expire.
 */
export function isExpired(
  offer: { validUntil: Date | null; status: OfferStatus; verificationStatus: VerificationStatus },
  now: Date = new Date(),
): boolean {
  if (!offer.validUntil) return false;
  if (offer.verificationStatus === "REJECTED" || offer.verificationStatus === "EXPIRED") return false;
  return offer.status === "OFFERED" && offer.validUntil.getTime() < now.getTime();
}
