"use server";

import { refresh } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { consentSchema, formToObject, lookupSchema } from "@/lib/validators";
import { requireActionUser, requireVerifiedOrgUser } from "@/server/auth/session";
import { AppError, runAction } from "@/server/errors";
import { lookupLimiter } from "@/server/security/rate-limit";
import { grantConsent, lookupCandidateOffers, requestConsent, revokeConsent } from "@/server/services/consent.service";

export async function grantConsentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireActionUser(["CANDIDATE"]);
    await grantConsent(user, consentSchema.parse(formToObject(formData, ["fields"])));
    refresh();
    return { ok: true, message: "Sharing settings saved." };
  });
}

export async function revokeConsentAction(consentId: string, _prev: ActionState): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireActionUser(["CANDIDATE"]);
    await revokeConsent(user, consentId);
    refresh();
    return { ok: true, message: "Access revoked." };
  });
}

export type LookupState =
  | (ActionState & { result?: Awaited<ReturnType<typeof lookupCandidateOffers>>; email?: string })
  | null;

export async function lookupCandidateAction(_prev: LookupState, formData: FormData): Promise<LookupState> {
  let result: Awaited<ReturnType<typeof lookupCandidateOffers>> | undefined;
  let email: string | undefined;
  const state = await runAction(async () => {
    const user = await requireVerifiedOrgUser();
    if (!lookupLimiter.check(user.id).allowed) throw new AppError("RATE_LIMITED", "Lookup limit reached. Try again later.");
    email = lookupSchema.parse(formToObject(formData)).candidateEmail;
    result = await lookupCandidateOffers(user, email);
    return { ok: true };
  });
  return state && { ...state, result, email };
}

export async function requestConsentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireVerifiedOrgUser();
    await requestConsent(user, lookupSchema.parse(formToObject(formData)).candidateEmail);
    return { ok: true, message: "Request sent. The candidate will be notified if they have an account." };
  });
}
