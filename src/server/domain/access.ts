import type { Role } from "@/generated/prisma/enums";

/**
 * Object-level authorization rules. Role checks alone are not enough: an HR user may only
 * act on offers of their own organization, and a candidate only on their own offers.
 * Other organizations see a candidate's offers exclusively through consent (see consent.ts).
 */

export interface Viewer {
  id: string;
  role: Role;
  organizationId: string | null;
  organizationVerified?: boolean;
}

export interface OfferOwnership {
  candidateId: string;
  organizationId: string | null;
}

const isOrgRole = (role: Role) => role === "HR" || role === "COMPANY_ADMIN";

export function canViewOffer(viewer: Viewer, offer: OfferOwnership): boolean {
  if (viewer.role === "ADMIN") return true;
  if (viewer.role === "CANDIDATE") return offer.candidateId === viewer.id;
  if (isOrgRole(viewer.role)) return offer.organizationId !== null && offer.organizationId === viewer.organizationId;
  return false;
}

/** The claimed issuing organization (if verified) or a platform admin may verify a candidate-submitted letter. */
export function canReviewOffer(viewer: Viewer, offer: OfferOwnership): boolean {
  if (viewer.role === "ADMIN") return true;
  return (
    isOrgRole(viewer.role) &&
    Boolean(viewer.organizationVerified) &&
    offer.organizationId !== null &&
    offer.organizationId === viewer.organizationId
  );
}

export function canUpdateLifecycle(viewer: Viewer, offer: OfferOwnership): boolean {
  if (viewer.role === "CANDIDATE") return offer.candidateId === viewer.id;
  return canReviewOffer(viewer, offer) && viewer.role !== "ADMIN";
}

/** "Riya Sharma" → "R*** S****" – lets a verifier confirm a name without exposing it publicly. */
export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + "*".repeat(Math.max(2, part.length - 1)))
    .join(" ");
}
