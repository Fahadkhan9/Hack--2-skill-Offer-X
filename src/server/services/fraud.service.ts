import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { fraudReportSchema } from "@/lib/validators";
import { db, type Tx } from "@/server/db";
import { AppError, notFound } from "@/server/errors";
import type { CurrentUser } from "@/server/auth/session";
import { canFileAppeal, canMoveReport, validateDecisionReason } from "@/server/domain/blacklist";
import { isValidPublicOfferId } from "@/server/domain/public-id";
import { recordAudit } from "./audit.service";
import { notify, notifyAdmins, notifyOrganization } from "./notification.service";

/** Defense in depth: every recorded decision must carry a substantive reason, whatever the caller. */
function assertDecisionReason(reason: string) {
  const error = validateDecisionReason(reason);
  if (error) throw new AppError("VALIDATION", error, { reason: [error] });
}

/* ----------------------------------------------------------------------------------------------
 * Reporting
 * -------------------------------------------------------------------------------------------- */

/**
 * The subject of an offer report is whoever is accountable for the document:
 * the company for officially issued offers, the candidate for self-uploaded letters.
 */
export async function fileReport(reporter: CurrentUser, input: z.infer<typeof fraudReportSchema>) {
  let subject: { subjectType: "USER" | "ORGANIZATION"; subjectUserId?: string; subjectOrgId?: string; offerId?: string };

  if (input.target === "OFFER") {
    const offer = isValidPublicOfferId(input.offerPublicId)
      ? await db.offer.findUnique({
          where: { publicId: input.offerPublicId },
          select: { id: true, source: true, candidateId: true, organizationId: true },
        })
      : null;
    if (!offer) throw new AppError("VALIDATION", "Offer not found.", { offerPublicId: ["No offer with this ID exists."] });
    subject =
      offer.source === "COMPANY_ISSUED" && offer.organizationId
        ? { subjectType: "ORGANIZATION", subjectOrgId: offer.organizationId, offerId: offer.id }
        : { subjectType: "USER", subjectUserId: offer.candidateId, offerId: offer.id };
  } else {
    const org = await db.organization.findUnique({ where: { id: input.organizationId }, select: { id: true } });
    if (!org) throw new AppError("VALIDATION", "Organization not found.", { organizationId: ["Choose an organization."] });
    subject = { subjectType: "ORGANIZATION", subjectOrgId: org.id };
  }

  if (subject.subjectUserId === reporter.id) throw new AppError("VALIDATION", "You cannot report your own offer.");

  return db.$transaction(async (tx) => {
    const report = await tx.fraudReport.create({
      data: { reporterId: reporter.id, category: input.category, description: input.description, evidence: input.evidence, ...subject },
      select: { id: true },
    });
    await recordAudit(tx, {
      actorId: reporter.id,
      action: "FRAUD_REPORTED",
      entityType: "FRAUD_REPORT",
      entityId: report.id,
      metadata: { category: input.category, ...subject },
    });
    await notifyAdmins(tx, { title: "New fraud report", body: `Category: ${input.category}`, link: `/admin/reports/${report.id}` });
    return report;
  });
}

export function listReportsByReporter(reporterId: string) {
  return db.fraudReport.findMany({
    where: { reporterId },
    orderBy: { createdAt: "desc" },
    select: { id: true, category: true, status: true, createdAt: true, decisionReason: true, offer: { select: { publicId: true } }, subjectOrg: { select: { name: true } } },
  });
}

const reportListSelect = {
  id: true,
  category: true,
  status: true,
  subjectType: true,
  createdAt: true,
  offer: { select: { publicId: true } },
  subjectUser: { select: { name: true } },
  subjectOrg: { select: { name: true } },
} satisfies Prisma.FraudReportSelect;

export function listReports() {
  return db.fraudReport.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100, select: reportListSelect });
}

export async function getReport(reportId: string) {
  const report = await db.fraudReport.findUnique({
    where: { id: reportId },
    include: {
      reporter: { select: { name: true, email: true, role: true } },
      reviewer: { select: { name: true } },
      offer: { select: { id: true, publicId: true, companyName: true, roleTitle: true, verificationStatus: true, aiRiskScore: true } },
      subjectUser: { select: { id: true, name: true, email: true, blacklisted: true } },
      subjectOrg: { select: { id: true, name: true, domain: true, blacklisted: true } },
      blacklistEntry: { include: { appeals: { orderBy: { createdAt: "desc" } } } },
    },
  });
  if (!report) throw notFound("Report");
  return report;
}

/* ----------------------------------------------------------------------------------------------
 * Investigation and decision
 * -------------------------------------------------------------------------------------------- */

export async function startInvestigation(admin: CurrentUser, reportId: string, notes: string) {
  await db.$transaction(async (tx) => {
    const report = await tx.fraudReport.findUnique({ where: { id: reportId }, select: { status: true, reporterId: true } });
    if (!report) throw notFound("Report");
    if (!canMoveReport(report.status, "UNDER_REVIEW")) throw new AppError("CONFLICT", "This report is not open.");
    await tx.fraudReport.update({ where: { id: reportId }, data: { status: "UNDER_REVIEW", reviewerId: admin.id, investigationNotes: notes } });
    await recordAudit(tx, { actorId: admin.id, action: "INVESTIGATION_STARTED", entityType: "FRAUD_REPORT", entityId: reportId, metadata: { notes } });
    await notify(tx, { userId: report.reporterId, title: "Your report is under investigation", body: "An administrator is reviewing the evidence.", link: "/reports" });
  });
}

async function setSubjectBlacklisted(tx: Tx, subject: { subjectUserId: string | null; subjectOrgId: string | null }, blacklisted: boolean) {
  if (subject.subjectUserId) await tx.user.update({ where: { id: subject.subjectUserId }, data: { blacklisted } });
  if (subject.subjectOrgId) await tx.organization.update({ where: { id: subject.subjectOrgId }, data: { blacklisted } });
}

async function notifySubject(tx: Tx, subject: { subjectUserId: string | null; subjectOrgId: string | null }, title: string, body: string) {
  const message = { title, body, link: "/appeals" };
  if (subject.subjectUserId) await notify(tx, { ...message, userId: subject.subjectUserId });
  if (subject.subjectOrgId) await notifyOrganization(tx, subject.subjectOrgId, message);
}

/**
 * Closes an investigation. Blacklisting is only possible here, on an UPHELD report under review,
 * which guarantees that every blacklist entry is backed by a recorded investigation and reason.
 */
export async function decideReport(
  admin: CurrentUser,
  reportId: string,
  decision: "UPHELD" | "DISMISSED",
  reason: string,
  blacklist: boolean,
) {
  assertDecisionReason(reason);
  await db.$transaction(async (tx) => {
    const report = await tx.fraudReport.findUnique({
      where: { id: reportId },
      select: { status: true, reporterId: true, offerId: true, subjectType: true, subjectUserId: true, subjectOrgId: true },
    });
    if (!report) throw notFound("Report");
    if (!canMoveReport(report.status, decision)) {
      throw new AppError("CONFLICT", "Start an investigation before deciding this report.");
    }
    await tx.fraudReport.update({ where: { id: reportId }, data: { status: decision, decisionReason: reason, decidedAt: new Date(), reviewerId: admin.id } });
    await recordAudit(tx, { actorId: admin.id, action: `REPORT_${decision}`, entityType: "FRAUD_REPORT", entityId: reportId, metadata: { reason, blacklist } });

    if (decision === "UPHELD" && report.offerId) {
      await tx.offer.update({ where: { id: report.offerId }, data: { verificationStatus: "REJECTED", rejectionReason: `Fraud report upheld: ${reason}` } });
      await recordAudit(tx, { actorId: admin.id, action: "OFFER_REJECTED", entityType: "OFFER", entityId: report.offerId, metadata: { reportId } });
    }

    if (decision === "UPHELD" && blacklist) {
      const entry = await tx.blacklistEntry.create({
        data: { reportId, subjectType: report.subjectType, subjectUserId: report.subjectUserId, subjectOrgId: report.subjectOrgId, reason },
        select: { id: true },
      });
      await setSubjectBlacklisted(tx, report, true);
      await recordAudit(tx, { actorId: admin.id, action: "BLACKLISTED", entityType: "BLACKLIST", entityId: entry.id, metadata: { reportId, subjectType: report.subjectType } });
      await notifySubject(tx, report, "You have been blacklisted", `Following an upheld fraud investigation: ${reason}. You may file an appeal.`);
    }

    await notify(tx, {
      userId: report.reporterId,
      title: `Your report was ${decision.toLowerCase()}`,
      body: reason,
      link: "/reports",
    });
  });
}

/* ----------------------------------------------------------------------------------------------
 * Blacklist and appeals
 * -------------------------------------------------------------------------------------------- */

export function listBlacklist() {
  return db.blacklistEntry.findMany({
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      subjectType: true,
      reason: true,
      active: true,
      createdAt: true,
      liftedAt: true,
      reportId: true,
      subjectUser: { select: { name: true, email: true } },
      subjectOrg: { select: { name: true, domain: true } },
      appeals: { select: { id: true, status: true } },
    },
  });
}

/** Blacklist entries that concern this user directly or their organization. */
export function listOwnBlacklistEntries(user: CurrentUser) {
  const or: Prisma.BlacklistEntryWhereInput[] = [{ subjectUserId: user.id }];
  if (user.organizationId && user.role === "COMPANY_ADMIN") or.push({ subjectOrgId: user.organizationId });
  return db.blacklistEntry.findMany({
    where: { OR: or },
    orderBy: { createdAt: "desc" },
    include: {
      report: { select: { category: true, evidence: true, decisionReason: true } },
      appeals: { orderBy: { createdAt: "desc" }, select: { id: true, status: true, explanation: true, decisionReason: true, createdAt: true } },
    },
  });
}

export async function fileAppeal(user: CurrentUser, blacklistEntryId: string, explanation: string) {
  const entries = await listOwnBlacklistEntries(user);
  const entry = entries.find((e) => e.id === blacklistEntryId);
  if (!entry) throw notFound("Blacklist entry");
  if (!canFileAppeal(entry, entry.appeals)) throw new AppError("CONFLICT", "An appeal is already pending, or this entry is no longer active.");
  await db.$transaction(async (tx) => {
    const appeal = await tx.appeal.create({ data: { blacklistEntryId, appellantId: user.id, explanation }, select: { id: true } });
    await recordAudit(tx, { actorId: user.id, action: "APPEAL_FILED", entityType: "APPEAL", entityId: appeal.id, metadata: { blacklistEntryId } });
    await notifyAdmins(tx, { title: "New blacklist appeal", body: explanation.slice(0, 140), link: "/admin/appeals" });
  });
}

export function listPendingAppeals() {
  return db.appeal.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    take: 100,
    include: {
      appellant: { select: { name: true, email: true } },
      blacklistEntry: {
        select: {
          id: true,
          reason: true,
          reportId: true,
          subjectType: true,
          subjectUser: { select: { name: true } },
          subjectOrg: { select: { name: true } },
        },
      },
    },
  });
}

export async function decideAppeal(admin: CurrentUser, appealId: string, decision: "GRANTED" | "DENIED", reason: string) {
  assertDecisionReason(reason);
  await db.$transaction(async (tx) => {
    const appeal = await tx.appeal.findUnique({
      where: { id: appealId },
      select: { status: true, appellantId: true, blacklistEntry: { select: { id: true, subjectUserId: true, subjectOrgId: true } } },
    });
    if (!appeal) throw notFound("Appeal");
    if (appeal.status !== "PENDING") throw new AppError("CONFLICT", "This appeal has already been decided.");
    await tx.appeal.update({ where: { id: appealId }, data: { status: decision, decisionReason: reason, reviewerId: admin.id, decidedAt: new Date() } });
    if (decision === "GRANTED") {
      await tx.blacklistEntry.update({ where: { id: appeal.blacklistEntry.id }, data: { active: false, liftedAt: new Date() } });
      await setSubjectBlacklisted(tx, appeal.blacklistEntry, false);
    }
    await recordAudit(tx, { actorId: admin.id, action: `APPEAL_${decision}`, entityType: "APPEAL", entityId: appealId, metadata: { reason } });
    await notify(tx, {
      userId: appeal.appellantId,
      title: decision === "GRANTED" ? "Appeal granted – blacklist lifted" : "Appeal denied",
      body: reason,
      link: "/appeals",
    });
  });
}
