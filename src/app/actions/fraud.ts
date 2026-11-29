"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import {
  appealDecisionSchema,
  appealSchema,
  formToObject,
  fraudReportSchema,
  orgReviewSchema,
  reportDecisionSchema,
  reviewNotesSchema,
} from "@/lib/validators";
import { requireActionUser } from "@/server/auth/session";
import { runAction } from "@/server/errors";
import { decideAppeal, decideReport, fileAppeal, fileReport, startInvestigation } from "@/server/services/fraud.service";
import { reviewOrganization } from "@/server/services/organization.service";

export async function fileReportAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const user = await requireActionUser();
    await fileReport(user, fraudReportSchema.parse(formToObject(formData)));
    return { ok: true };
  });
  if (result?.ok) redirect("/reports?filed=1");
  return result;
}

export async function startInvestigationAction(reportId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireActionUser(["ADMIN"]);
    await startInvestigation(admin, reportId, reviewNotesSchema.parse(formToObject(formData)).notes);
    refresh();
    return { ok: true, message: "Investigation started." };
  });
}

export async function decideReportAction(reportId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireActionUser(["ADMIN"]);
    const input = reportDecisionSchema.parse(formToObject(formData));
    await decideReport(admin, reportId, input.decision, input.reason, input.blacklist);
    refresh();
    return { ok: true, message: "Decision recorded." };
  });
}

export async function fileAppealAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireActionUser();
    const input = appealSchema.parse(formToObject(formData));
    await fileAppeal(user, input.blacklistEntryId, input.explanation);
    refresh();
    return { ok: true, message: "Appeal submitted. An administrator will review it." };
  });
}

export async function decideAppealAction(appealId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireActionUser(["ADMIN"]);
    const input = appealDecisionSchema.parse(formToObject(formData));
    await decideAppeal(admin, appealId, input.decision, input.reason);
    refresh();
    return { ok: true, message: "Appeal decided." };
  });
}

export async function reviewOrganizationAction(organizationId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requireActionUser(["ADMIN"]);
    const input = orgReviewSchema.parse(formToObject(formData));
    await reviewOrganization(admin.id, organizationId, input.decision, input.note);
    refresh();
    return { ok: true, message: "Organization updated." };
  });
}
