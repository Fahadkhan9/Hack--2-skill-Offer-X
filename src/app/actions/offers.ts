"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { candidateOfferSchema, formToObject, issueOfferSchema, offerStatusSchema, reviewOfferSchema } from "@/lib/validators";
import { getOfferAnalyzer } from "@/server/ai/gemini-analyzer";
import type { OfferAnalysis } from "@/server/ai/offer-analysis";
import { requireActionUser, requireVerifiedOrgUser } from "@/server/auth/session";
import { AppError, runAction } from "@/server/errors";
import { uploadLimiter } from "@/server/security/rate-limit";
import {
  extractOfferDetails,
  issueOffer,
  reviewOffer,
  submitCandidateOffer,
  updateOfferStatus,
  type UploadedFile,
} from "@/server/services/offer.service";

async function readUploadedFile(formData: FormData): Promise<UploadedFile> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new AppError("VALIDATION", "Attach your offer letter.", { file: ["Choose a PDF, PNG or JPEG file."] });
  }
  return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
}

function enforceUploadLimit(userId: string) {
  const limit = uploadLimiter.check(userId);
  if (!limit.allowed) throw new AppError("RATE_LIMITED", "Upload limit reached. Please try again later.");
}

export type ExtractState = { ok: boolean; message?: string; analysis?: OfferAnalysis } | null;

/** AI/OCR pre-fill for the upload form. The candidate still reviews and confirms every field. */
export async function extractOfferAction(_prev: ExtractState, formData: FormData): Promise<ExtractState> {
  try {
    const user = await requireActionUser(["CANDIDATE"]);
    enforceUploadLimit(user.id);
    const analysis = await extractOfferDetails(await readUploadedFile(formData), getOfferAnalyzer());
    if (!analysis) return { ok: false, message: "AI extraction is unavailable right now – please fill in the details manually." };
    return { ok: true, analysis, message: "Details extracted. Please check every field before submitting." };
  } catch (error) {
    return { ok: false, message: error instanceof AppError ? error.message : "Could not read the document." };
  }
}

export async function submitOfferAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let offerId: string | null = null;
  const result = await runAction(async () => {
    const user = await requireActionUser(["CANDIDATE"]);
    enforceUploadLimit(user.id);
    const input = candidateOfferSchema.parse(formToObject(formData));
    const offer = await submitCandidateOffer(user, input, await readUploadedFile(formData), getOfferAnalyzer());
    offerId = offer.id;
    return { ok: true };
  });
  if (result?.ok && offerId) redirect(`/offers/${offerId}?submitted=1`);
  return result;
}

export async function issueOfferAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let offerId: string | null = null;
  const result = await runAction(async () => {
    const user = await requireVerifiedOrgUser();
    const offer = await issueOffer(user, issueOfferSchema.parse(formToObject(formData)));
    offerId = offer.id;
    return { ok: true };
  });
  if (result?.ok && offerId) redirect(`/offers/${offerId}?issued=1`);
  return result;
}

export async function reviewOfferAction(offerId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireActionUser(["HR", "COMPANY_ADMIN", "ADMIN"]);
    const input = reviewOfferSchema.parse(formToObject(formData));
    await reviewOffer(user, offerId, input.decision, input.reason);
    refresh();
    return { ok: true, message: input.decision === "VERIFY" ? "Offer verified." : "Offer rejected." };
  });
}

export async function updateOfferStatusAction(offerId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireActionUser(["CANDIDATE", "HR", "COMPANY_ADMIN"]);
    const { status } = offerStatusSchema.parse(formToObject(formData));
    await updateOfferStatus(user, offerId, status);
    refresh();
    return { ok: true, message: "Status updated." };
  });
}
