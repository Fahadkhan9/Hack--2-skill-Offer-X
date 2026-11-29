import "server-only";
import { db } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import { recordAudit } from "./audit.service";
import { notifyOrganization } from "./notification.service";

export function listVerifiedOrganizations() {
  return db.organization.findMany({
    where: { verificationStatus: "VERIFIED", blacklisted: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true, domain: true },
  });
}

export function listOrganizationsForReview() {
  return db.organization.findMany({
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      name: true,
      domain: true,
      registrationNumber: true,
      website: true,
      verificationStatus: true,
      reviewNote: true,
      blacklisted: true,
      createdAt: true,
      _count: { select: { members: true, offers: true } },
    },
  });
}

export async function getOrganizationProfile(organizationId: string) {
  const org = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      domain: true,
      registrationNumber: true,
      website: true,
      verificationStatus: true,
      reviewNote: true,
      blacklisted: true,
      members: { select: { id: true, name: true, email: true, role: true }, orderBy: { name: "asc" } },
    },
  });
  if (!org) throw notFound("Organization");
  return org;
}

export async function reviewOrganization(adminId: string, organizationId: string, decision: "VERIFIED" | "REJECTED", note: string) {
  return db.$transaction(async (tx) => {
    const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { verificationStatus: true } });
    if (!org) throw notFound("Organization");
    if (org.verificationStatus === decision) throw new AppError("CONFLICT", `Organization is already ${decision.toLowerCase()}.`);
    await tx.organization.update({ where: { id: organizationId }, data: { verificationStatus: decision, reviewNote: note } });
    await recordAudit(tx, {
      actorId: adminId,
      action: decision === "VERIFIED" ? "ORGANIZATION_VERIFIED" : "ORGANIZATION_REJECTED",
      entityType: "ORGANIZATION",
      entityId: organizationId,
      metadata: { note },
    });
    await notifyOrganization(tx, organizationId, {
      title: decision === "VERIFIED" ? "Organization verified" : "Organization verification rejected",
      body: decision === "VERIFIED" ? "You can now issue and verify offer letters." : `Reason: ${note}`,
      link: "/hr/organization",
    });
  });
}
