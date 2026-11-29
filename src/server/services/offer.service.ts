import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { OfferStatus } from "@/generated/prisma/enums";
import type { candidateOfferSchema, issueOfferSchema } from "@/lib/validators";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { AppError, forbidden, notFound } from "@/server/errors";
import type { CurrentUser } from "@/server/auth/session";
import type { OfferAnalysis, OfferAnalyzer } from "@/server/ai/offer-analysis";
import { canReviewOffer, canUpdateLifecycle, canViewOffer, maskName } from "@/server/domain/access";
import {
  findNearDuplicate,
  normalizeCompanyName,
  offerFingerprint,
  sha256Hex,
} from "@/server/domain/duplicate-detection";
import {
  combineRiskScore,
  compareClaimWithDocument,
  evaluateFraudRules,
  type RiskFlag,
} from "@/server/domain/fraud-rules";
import { canReview, canTransition, isExpired } from "@/server/domain/offer-status";
import { generatePublicOfferId, isValidPublicOfferId } from "@/server/domain/public-id";
import { decryptDocument, encryptDocument } from "@/server/security/document-cipher";
import { sanitizeFileName, validateUpload } from "@/server/security/file-validation";
import { signOffer, verifyOfferSignature } from "@/server/security/offer-signature";
import { recordAudit } from "./audit.service";
import { renderOfficialOfferLetter } from "./offer-letter-pdf";
import { notify, notifyOrganization } from "./notification.service";

/** Letters from other candidates this similar are almost certainly a copied template with the name swapped. */
const COPIED_LETTER_THRESHOLD = 0.95;
/** Bounded window of recent letters compared for near-duplicates (keeps uploads O(window), not O(all letters)). */
const SIMILARITY_WINDOW = 200;

const encryptionKey = () => Buffer.from(env().DOCUMENT_ENCRYPTION_KEY, "base64");

export const offerSummarySelect = {
  id: true,
  publicId: true,
  companyName: true,
  roleTitle: true,
  ctc: true,
  fixedPay: true,
  variablePay: true,
  status: true,
  verificationStatus: true,
  source: true,
  aiRiskScore: true,
  validUntil: true,
  createdAt: true,
} satisfies Prisma.OfferSelect;

/* ----------------------------------------------------------------------------------------------
 * Expiry
 * -------------------------------------------------------------------------------------------- */

/** Marks offers whose acceptance deadline passed as EXPIRED. Called lazily before listing offers. */
export async function expireStaleOffers(scope: Prisma.OfferWhereInput = {}) {
  const now = new Date();
  const stale = await db.offer.findMany({
    where: {
      ...scope,
      status: "OFFERED",
      verificationStatus: { in: ["PENDING_VERIFICATION", "VERIFIED"] },
      validUntil: { lt: now },
    },
    select: { id: true, candidateId: true, publicId: true, validUntil: true, status: true, verificationStatus: true },
  });
  const expired = stale.filter((offer) => isExpired(offer, now));
  if (expired.length === 0) return;
  await db.$transaction(async (tx) => {
    await tx.offer.updateMany({ where: { id: { in: expired.map((o) => o.id) } }, data: { verificationStatus: "EXPIRED" } });
    for (const offer of expired) {
      await recordAudit(tx, { actorId: null, action: "OFFER_EXPIRED", entityType: "OFFER", entityId: offer.id });
      await notify(tx, {
        userId: offer.candidateId,
        title: "Offer expired",
        body: `Offer ${offer.publicId} passed its acceptance deadline and is now marked Expired.`,
        link: `/offers/${offer.id}`,
      });
    }
  });
}

/* ----------------------------------------------------------------------------------------------
 * Candidate uploads
 * -------------------------------------------------------------------------------------------- */

export interface UploadedFile {
  bytes: Uint8Array;
  name: string;
}

function validateFileOrThrow(file: UploadedFile) {
  const result = validateUpload(file.bytes);
  if (!result.ok) throw new AppError("VALIDATION", result.error, { file: [result.error] });
  return result.mimeType;
}

/** OCR / AI extraction used to pre-fill the upload form. */
export async function extractOfferDetails(file: UploadedFile, analyzer: OfferAnalyzer): Promise<OfferAnalysis | null> {
  const mimeType = validateFileOrThrow(file);
  return analyzer.analyze(file.bytes, mimeType);
}

async function findVerifiedOrganizationByName(companyName: string) {
  const target = normalizeCompanyName(companyName);
  // The verified-organization list is small and indexed by status; normalization must happen in code.
  const orgs = await db.organization.findMany({
    where: { verificationStatus: "VERIFIED" },
    select: { id: true, name: true, domain: true, blacklisted: true },
  });
  return orgs.find((org) => normalizeCompanyName(org.name) === target) ?? null;
}

function aiFlags(analysis: OfferAnalysis | null): RiskFlag[] {
  if (!analysis) return [];
  const flags: RiskFlag[] = [];
  if (!analysis.isOfferLetter) {
    flags.push({ code: "NOT_AN_OFFER_LETTER", severity: "HIGH", message: "The document does not look like an offer letter." });
  }
  return flags;
}

export async function submitCandidateOffer(
  candidate: CurrentUser,
  input: z.infer<typeof candidateOfferSchema>,
  file: UploadedFile,
  analyzer: OfferAnalyzer,
) {
  if (candidate.blacklisted) throw forbidden("Blacklisted accounts cannot upload offers. You can file an appeal.");
  const mimeType = validateFileOrThrow(file);
  const fileHash = sha256Hex(file.bytes);
  const organization = await findVerifiedOrganizationByName(input.companyName);
  const fingerprint = offerFingerprint({ candidateId: candidate.id, ...input });

  const sameOffer = await db.offer.findFirst({
    where: { candidateId: candidate.id, fingerprint, verificationStatus: { not: "REJECTED" } },
    select: { publicId: true },
  });
  if (sameOffer) {
    throw new AppError("CONFLICT", `This offer is already on your profile as ${sameOffer.publicId}.`);
  }

  const flags: RiskFlag[] = [];
  let duplicateOfId: string | null = null;

  const sameFile = await db.offerDocument.findFirst({
    where: { sha256: fileHash },
    select: { offer: { select: { id: true, candidateId: true, publicId: true } } },
  });
  if (sameFile?.offer.candidateId === candidate.id) {
    throw new AppError("CONFLICT", `You already uploaded this exact file as ${sameFile.offer.publicId}.`);
  }
  if (sameFile) {
    duplicateOfId = sameFile.offer.id;
    flags.push({
      code: "DUPLICATE_DOCUMENT",
      severity: "HIGH",
      message: `This exact file was already submitted by another candidate (${sameFile.offer.publicId}).`,
    });
  }

  const analysis = await analyzer.analyze(file.bytes, mimeType);

  if (!duplicateOfId && analysis?.letterText) {
    const recentLetters = await db.offerDocument.findMany({
      where: {
        extractedText: { not: null },
        offer: { candidateId: { not: candidate.id }, companyName: { equals: input.companyName, mode: "insensitive" } },
      },
      orderBy: { offer: { createdAt: "desc" } },
      take: SIMILARITY_WINDOW,
      select: { extractedText: true, offer: { select: { id: true, publicId: true } } },
    });
    const match = findNearDuplicate(
      analysis.letterText,
      recentLetters.map((d) => ({ offerId: d.offer.id, text: d.extractedText ?? "" })),
      COPIED_LETTER_THRESHOLD,
    );
    if (match?.kind === "TEXT_SIMILARITY") {
      duplicateOfId = match.offerId;
      flags.push({
        code: "NEAR_DUPLICATE_LETTER",
        severity: "HIGH",
        message: `Letter text is ${Math.round(match.similarity * 100)}% identical to another candidate's letter.`,
      });
    }
  }

  flags.push(
    ...evaluateFraudRules({
      ...input,
      contactDomain: analysis?.contactEmailDomain ?? null,
      companyVerifiedOnPlatform: Boolean(organization && !organization.blacklisted),
      registeredDomain: organization?.domain ?? null,
      letterText: analysis?.letterText ?? null,
    }),
    ...aiFlags(analysis),
  );
  if (analysis) flags.push(...compareClaimWithDocument(input, analysis, normalizeCompanyName));
  if (organization?.blacklisted) {
    flags.push({ code: "BLACKLISTED_COMPANY", severity: "HIGH", message: "The company is blacklisted for verified fraud." });
  }

  const riskScore = combineRiskScore(flags, analysis?.fraudRiskScore);
  const displayedFlags = [
    ...flags,
    ...(analysis?.fraudSignals ?? []).map((message) => ({ code: "AI_SIGNAL", severity: "LOW" as const, message })),
  ];
  const encrypted = encryptDocument(file.bytes, encryptionKey());

  const offer = await db.$transaction(async (tx) => {
    const created = await tx.offer.create({
      data: {
        publicId: generatePublicOfferId(),
        candidateId: candidate.id,
        organizationId: organization?.id ?? null,
        companyName: organization?.name ?? input.companyName,
        roleTitle: input.roleTitle,
        location: input.location || null,
        ctc: input.ctc,
        fixedPay: input.fixedPay,
        variablePay: input.variablePay,
        joiningDate: input.joiningDate ?? null,
        validUntil: input.validUntil ?? null,
        source: "CANDIDATE_UPLOADED",
        fingerprint,
        aiRiskScore: riskScore,
        aiSummary: analysis?.summary || (analysis ? null : "AI analysis unavailable – rule-based checks only."),
        riskFlags: displayedFlags as unknown as Prisma.InputJsonArray,
        duplicateOfId,
        document: {
          create: {
            fileName: sanitizeFileName(file.name),
            mimeType,
            sizeBytes: file.bytes.length,
            sha256: fileHash,
            ...encrypted,
            extractedText: analysis?.letterText || null,
          },
        },
      },
      select: { id: true, publicId: true },
    });
    await recordAudit(tx, {
      actorId: candidate.id,
      action: "OFFER_UPLOADED",
      entityType: "OFFER",
      entityId: created.id,
      metadata: { publicId: created.publicId, fileSha256: fileHash, riskScore, flags: flags.map((f) => f.code) },
    });
    if (organization) {
      await notifyOrganization(tx, organization.id, {
        title: "Offer letter awaiting verification",
        body: `A candidate submitted ${created.publicId} (${input.roleTitle}) claiming to be issued by your organization.`,
        link: `/offers/${created.id}`,
      });
    }
    return created;
  });
  return { ...offer, riskScore, flags: displayedFlags };
}

/* ----------------------------------------------------------------------------------------------
 * Company-issued offers
 * -------------------------------------------------------------------------------------------- */

export async function issueOffer(issuer: CurrentUser & { organizationId: string }, input: z.infer<typeof issueOfferSchema>) {
  const [candidate, organization] = await Promise.all([
    db.user.findUnique({ where: { email: input.candidateEmail }, select: { id: true, role: true, name: true } }),
    db.organization.findUniqueOrThrow({ where: { id: issuer.organizationId }, select: { id: true, name: true } }),
  ]);
  if (!candidate || candidate.role !== "CANDIDATE") {
    throw new AppError("VALIDATION", "No candidate account uses this e-mail.", {
      candidateEmail: ["Ask the candidate to register on OfferTrust first."],
    });
  }
  const fingerprint = offerFingerprint({ candidateId: candidate.id, companyName: organization.name, ...input });
  const existing = await db.offer.findFirst({
    where: { fingerprint, verificationStatus: { not: "REJECTED" } },
    select: { publicId: true },
  });
  if (existing) throw new AppError("CONFLICT", `An identical offer already exists (${existing.publicId}).`);

  const publicId = generatePublicOfferId();
  const signature = signOffer(
    { publicId, organizationId: organization.id, candidateId: candidate.id, ...input },
    env().OFFER_SIGNING_SECRET,
  );

  return db.$transaction(async (tx) => {
    const offer = await tx.offer.create({
      data: {
        publicId,
        candidateId: candidate.id,
        organizationId: organization.id,
        companyName: organization.name,
        roleTitle: input.roleTitle,
        location: input.location || null,
        ctc: input.ctc,
        fixedPay: input.fixedPay,
        variablePay: input.variablePay,
        joiningDate: input.joiningDate ?? null,
        validUntil: input.validUntil ?? null,
        source: "COMPANY_ISSUED",
        verificationStatus: "VERIFIED",
        fingerprint,
        signature,
        aiRiskScore: 0,
        issuedById: issuer.id,
        reviewedById: issuer.id,
        reviewedAt: new Date(),
      },
      select: { id: true, publicId: true },
    });
    await recordAudit(tx, {
      actorId: issuer.id,
      action: "OFFER_ISSUED",
      entityType: "OFFER",
      entityId: offer.id,
      metadata: { publicId, organizationId: organization.id },
    });
    await notify(tx, {
      userId: candidate.id,
      title: `New verified offer from ${organization.name}`,
      body: `${input.roleTitle} – offer ${publicId} was issued to you and is digitally signed.`,
      link: `/offers/${offer.id}`,
    });
    return offer;
  });
}

/* ----------------------------------------------------------------------------------------------
 * Reading offers
 * -------------------------------------------------------------------------------------------- */

export async function listCandidateOffers(candidateId: string) {
  await expireStaleOffers({ candidateId });
  return db.offer.findMany({ where: { candidateId }, orderBy: { createdAt: "desc" }, select: offerSummarySelect });
}

export async function listOrganizationOffers(organizationId: string) {
  await expireStaleOffers({ organizationId });
  return db.offer.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { ...offerSummarySelect, candidate: { select: { name: true, email: true } } },
  });
}

/** Candidate-uploaded letters waiting for this reviewer (the claimed organization, or admins for all). */
export function listPendingReviews(viewer: CurrentUser) {
  const where: Prisma.OfferWhereInput =
    viewer.role === "ADMIN"
      ? { verificationStatus: "PENDING_VERIFICATION" }
      : { verificationStatus: "PENDING_VERIFICATION", organizationId: viewer.organizationId ?? "__none__" };
  return db.offer.findMany({
    where,
    orderBy: [{ aiRiskScore: "desc" }, { createdAt: "asc" }],
    take: 100,
    select: { ...offerSummarySelect, candidate: { select: { name: true } } },
  });
}

export async function getOfferDetail(viewer: CurrentUser, offerId: string) {
  const offer = await db.offer.findUnique({
    where: { id: offerId },
    include: {
      candidate: { select: { id: true, name: true, email: true, blacklisted: true } },
      organization: { select: { id: true, name: true, domain: true, verificationStatus: true, blacklisted: true } },
      issuedBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      duplicateOf: { select: { id: true, publicId: true } },
      document: { select: { fileName: true, mimeType: true, sizeBytes: true, sha256: true } },
    },
  });
  if (!offer || !canViewOffer(viewer, offer)) throw notFound("Offer");
  const signatureValid =
    offer.source === "COMPANY_ISSUED" && offer.signature && offer.organizationId
      ? verifyOfferSignature(offer as typeof offer & { organizationId: string }, offer.signature, env().OFFER_SIGNING_SECRET)
      : null;
  return {
    offer,
    signatureValid,
    permissions: {
      review: canReviewOffer(viewer, offer) && canReview(offer.verificationStatus) && offer.source === "CANDIDATE_UPLOADED",
      updateLifecycle: canUpdateLifecycle(viewer, offer),
    },
    riskFlags: (offer.riskFlags ?? []) as unknown as RiskFlag[],
  };
}

/**
 * Returns the stored (decrypted) letter for candidate uploads, or renders the official signed
 * PDF for company-issued offers. Access is checked with the same rules as the offer itself.
 */
export async function getOfferDocument(viewer: CurrentUser, offerId: string) {
  const offer = await db.offer.findUnique({
    where: { id: offerId },
    include: { document: true, candidate: { select: { name: true } }, issuedBy: { select: { name: true } } },
  });
  if (!offer || !canViewOffer(viewer, offer)) throw notFound("Document");

  if (offer.document) {
    return {
      fileName: offer.document.fileName,
      mimeType: offer.document.mimeType,
      bytes: decryptDocument(offer.document, encryptionKey()),
    };
  }
  if (offer.source === "COMPANY_ISSUED" && offer.signature) {
    const bytes = await renderOfficialOfferLetter({
      ...offer,
      candidateName: offer.candidate.name,
      issuedAt: offer.createdAt,
      issuedBy: offer.issuedBy?.name ?? null,
      signature: offer.signature,
      verifyUrl: `${env().APP_URL}/verify/${offer.publicId}`,
    });
    return { fileName: `${offer.publicId}.pdf`, mimeType: "application/pdf", bytes };
  }
  throw notFound("Document");
}

/* ----------------------------------------------------------------------------------------------
 * Mutations: verification and lifecycle
 * -------------------------------------------------------------------------------------------- */

export async function reviewOffer(reviewer: CurrentUser, offerId: string, decision: "VERIFY" | "REJECT", reason: string) {
  return db.$transaction(async (tx) => {
    const offer = await tx.offer.findUnique({
      where: { id: offerId },
      select: { id: true, publicId: true, candidateId: true, organizationId: true, verificationStatus: true, source: true },
    });
    if (!offer || !canViewOffer(reviewer, offer)) throw notFound("Offer");
    if (!canReviewOffer(reviewer, offer)) throw forbidden("Only the issuing organization or an administrator can verify this offer.");
    if (!canReview(offer.verificationStatus)) throw new AppError("CONFLICT", "This offer has already been reviewed.");

    const verificationStatus = decision === "VERIFY" ? "VERIFIED" : "REJECTED";
    await tx.offer.update({
      where: { id: offer.id },
      data: { verificationStatus, rejectionReason: decision === "REJECT" ? reason : null, reviewedById: reviewer.id, reviewedAt: new Date() },
    });
    await recordAudit(tx, {
      actorId: reviewer.id,
      action: decision === "VERIFY" ? "OFFER_VERIFIED" : "OFFER_REJECTED",
      entityType: "OFFER",
      entityId: offer.id,
      metadata: { reason: reason || null },
    });
    await notify(tx, {
      userId: offer.candidateId,
      title: decision === "VERIFY" ? "Offer verified" : "Offer rejected",
      body:
        decision === "VERIFY"
          ? `Your offer ${offer.publicId} was verified by the issuing organization.`
          : `Your offer ${offer.publicId} was rejected. Reason: ${reason}`,
      link: `/offers/${offer.id}`,
    });
  });
}

export async function updateOfferStatus(actor: CurrentUser, offerId: string, next: OfferStatus) {
  return db.$transaction(async (tx) => {
    const offer = await tx.offer.findUnique({
      where: { id: offerId },
      select: { id: true, publicId: true, candidateId: true, organizationId: true, status: true, verificationStatus: true },
    });
    if (!offer || !canViewOffer(actor, offer)) throw notFound("Offer");
    if (!canUpdateLifecycle(actor, offer)) throw forbidden();
    if (!canTransition(offer.status, next, actor.role, offer.verificationStatus)) {
      throw new AppError("CONFLICT", `An offer cannot move from ${offer.status} to ${next}.`);
    }
    await tx.offer.update({ where: { id: offer.id }, data: { status: next } });
    await recordAudit(tx, {
      actorId: actor.id,
      action: "OFFER_STATUS_CHANGED",
      entityType: "OFFER",
      entityId: offer.id,
      metadata: { from: offer.status, to: next },
    });
    const message = {
      title: `Offer ${offer.publicId} is now ${next.toLowerCase()}`,
      body: `Status changed from ${offer.status.toLowerCase()} to ${next.toLowerCase()}.`,
      link: `/offers/${offer.id}`,
    };
    if (actor.role === "CANDIDATE") {
      if (offer.organizationId) await notifyOrganization(tx, offer.organizationId, message);
    } else {
      await notify(tx, { ...message, userId: offer.candidateId });
    }
  });
}

/* ----------------------------------------------------------------------------------------------
 * Public verification (no confidential data)
 * -------------------------------------------------------------------------------------------- */

export async function verifyPublicOffer(publicId: string) {
  const normalized = publicId.trim().toUpperCase();
  if (!isValidPublicOfferId(normalized)) return null;
  const offer = await db.offer.findUnique({
    where: { publicId: normalized },
    select: {
      id: true,
      publicId: true,
      companyName: true,
      roleTitle: true,
      source: true,
      verificationStatus: true,
      status: true,
      signature: true,
      organizationId: true,
      candidateId: true,
      ctc: true,
      fixedPay: true,
      variablePay: true,
      createdAt: true,
      candidate: { select: { name: true } },
      organization: { select: { verificationStatus: true, blacklisted: true } },
    },
  });
  if (!offer) return null;
  const signatureValid =
    offer.signature && offer.organizationId
      ? verifyOfferSignature(offer as typeof offer & { organizationId: string }, offer.signature, env().OFFER_SIGNING_SECRET)
      : null;
  // Deliberately omits compensation and the candidate's full identity.
  return {
    publicId: offer.publicId,
    companyName: offer.companyName,
    roleTitle: offer.roleTitle,
    candidateInitials: maskName(offer.candidate.name),
    source: offer.source,
    verificationStatus: offer.verificationStatus,
    status: offer.status,
    issuedAt: offer.createdAt,
    signatureValid,
    organizationVerified: offer.organization?.verificationStatus === "VERIFIED" && !offer.organization.blacklisted,
  };
}
