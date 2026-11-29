import "server-only";
import type { z } from "zod";
import type { consentSchema } from "@/lib/validators";
import { db } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import type { CurrentUser } from "@/server/auth/session";
import { discloseOffers } from "@/server/domain/consent";
import { recordAudit } from "./audit.service";
import { notify, notifyOrganization } from "./notification.service";

const DAY_MS = 24 * 60 * 60 * 1000;

export function listConsents(candidateId: string) {
  return db.consent.findMany({
    where: { candidateId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      fields: true,
      expiresAt: true,
      revokedAt: true,
      updatedAt: true,
      organization: { select: { id: true, name: true } },
    },
  });
}

export async function grantConsent(candidate: CurrentUser, input: z.infer<typeof consentSchema>) {
  const org = await db.organization.findUnique({
    where: { id: input.organizationId },
    select: { id: true, name: true, verificationStatus: true, blacklisted: true },
  });
  if (!org || org.verificationStatus !== "VERIFIED" || org.blacklisted) {
    throw new AppError("VALIDATION", "You can only share with verified organizations.", { organizationId: ["Choose a verified organization."] });
  }
  const expiresAt = input.durationDays > 0 ? new Date(Date.now() + input.durationDays * DAY_MS) : null;
  await db.$transaction(async (tx) => {
    const consent = await tx.consent.upsert({
      where: { candidateId_organizationId: { candidateId: candidate.id, organizationId: org.id } },
      create: { candidateId: candidate.id, organizationId: org.id, fields: input.fields, expiresAt },
      update: { fields: input.fields, expiresAt, revokedAt: null },
      select: { id: true },
    });
    await recordAudit(tx, {
      actorId: candidate.id,
      action: "CONSENT_GRANTED",
      entityType: "CONSENT",
      entityId: consent.id,
      metadata: { organizationId: org.id, fields: input.fields, expiresAt },
    });
    await notifyOrganization(tx, org.id, {
      title: "Candidate shared offer information",
      body: `${candidate.name} shared verified offer details with your organization.`,
      link: "/hr/lookup",
    });
  });
}

export async function revokeConsent(candidate: CurrentUser, consentId: string) {
  await db.$transaction(async (tx) => {
    const consent = await tx.consent.findUnique({ where: { id: consentId }, select: { candidateId: true, revokedAt: true } });
    if (!consent || consent.candidateId !== candidate.id) throw notFound("Consent");
    if (consent.revokedAt) return;
    await tx.consent.update({ where: { id: consentId }, data: { revokedAt: new Date() } });
    await recordAudit(tx, { actorId: candidate.id, action: "CONSENT_REVOKED", entityType: "CONSENT", entityId: consentId });
  });
}

/**
 * "Does this candidate hold another offer?" – the HR lookup.
 * Returns the same shape whether the candidate doesn't exist or hasn't consented, so the
 * lookup cannot be used to discover who is registered. Every successful disclosure is audited
 * and visible to the candidate.
 */
export async function lookupCandidateOffers(viewer: CurrentUser & { organizationId: string }, candidateEmail: string) {
  const candidate = await db.user.findUnique({
    where: { email: candidateEmail },
    select: { id: true, name: true, role: true, blacklisted: true },
  });
  if (!candidate || candidate.role !== "CANDIDATE") return { found: false as const };

  const [consent, offers] = await Promise.all([
    db.consent.findUnique({
      where: { candidateId_organizationId: { candidateId: candidate.id, organizationId: viewer.organizationId } },
      select: { fields: true, expiresAt: true, revokedAt: true },
    }),
    db.offer.findMany({
      // The viewer's own organization's offers are already visible to them; this is about *other* offers.
      where: { candidateId: candidate.id, organizationId: { not: viewer.organizationId } },
      orderBy: { createdAt: "desc" },
      select: {
        publicId: true,
        companyName: true,
        roleTitle: true,
        ctc: true,
        fixedPay: true,
        variablePay: true,
        status: true,
        verificationStatus: true,
      },
    }),
  ]);

  const disclosure = discloseOffers(offers, consent);
  if (!disclosure.consented) return { found: false as const, candidateId: candidate.id };

  await db.$transaction(async (tx) => {
    await recordAudit(tx, {
      actorId: viewer.id,
      action: "OFFERS_DISCLOSED",
      entityType: "USER",
      entityId: candidate.id,
      metadata: { organizationId: viewer.organizationId, fields: consent!.fields, offersShown: disclosure.offers.length },
    });
  });

  return {
    found: true as const,
    candidate: { name: candidate.name, blacklisted: candidate.blacklisted },
    fields: consent!.fields,
    expiresAt: consent!.expiresAt,
    offers: disclosure.offers,
  };
}

/** HR asks a candidate to share; the candidate decides on their consent page. */
export async function requestConsent(viewer: CurrentUser & { organizationId: string }, candidateEmail: string) {
  const candidate = await db.user.findUnique({ where: { email: candidateEmail }, select: { id: true, role: true } });
  // Silently succeed for unknown e-mails to avoid account enumeration.
  if (!candidate || candidate.role !== "CANDIDATE") return;
  const org = await db.organization.findUniqueOrThrow({ where: { id: viewer.organizationId }, select: { name: true } });
  await db.$transaction(async (tx) => {
    await notify(tx, {
      userId: candidate.id,
      title: `${org.name} requests access to your offers`,
      body: "You decide which details (if any) to share, and for how long. You can revoke access at any time.",
      link: "/candidate/consent",
    });
    await recordAudit(tx, {
      actorId: viewer.id,
      action: "CONSENT_REQUESTED",
      entityType: "USER",
      entityId: candidate.id,
      metadata: { organizationId: viewer.organizationId },
    });
  });
}

/** Who looked at the candidate's offer data, and when – shown on the candidate's consent page. */
export async function listDisclosures(candidateId: string) {
  const entries = await db.auditLog.findMany({
    where: { entityType: "USER", entityId: candidateId, action: { in: ["OFFERS_DISCLOSED", "CONSENT_REQUESTED"] } },
    orderBy: { id: "desc" },
    take: 30,
    select: { id: true, action: true, createdAt: true, metadata: true, actor: { select: { name: true } } },
  });
  const orgIds = [...new Set(entries.map((e) => (e.metadata as { organizationId?: string }).organizationId).filter(Boolean))] as string[];
  const orgs = await db.organization.findMany({ where: { id: { in: orgIds } }, select: { id: true, name: true } });
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  return entries.map((e) => ({
    id: e.id,
    action: e.action,
    createdAt: e.createdAt,
    actorName: e.actor?.name ?? "Unknown",
    organizationName: orgName.get((e.metadata as { organizationId?: string }).organizationId ?? "") ?? "Unknown organization",
  }));
}
