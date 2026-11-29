import type { AppealStatus, ReportStatus } from "@/generated/prisma/enums";

/**
 * Fraud report workflow: OPEN → UNDER_REVIEW → UPHELD | DISMISSED.
 * Blacklisting is only possible as the outcome of an UPHELD report with a written reason,
 * which guarantees every blacklist entry is backed by a recorded investigation.
 */

const REPORT_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  OPEN: ["UNDER_REVIEW", "DISMISSED"],
  UNDER_REVIEW: ["UPHELD", "DISMISSED"],
  UPHELD: [],
  DISMISSED: [],
};

export function canMoveReport(from: ReportStatus, to: ReportStatus): boolean {
  return REPORT_TRANSITIONS[from].includes(to);
}

export const MIN_DECISION_REASON_LENGTH = 20;

export function validateDecisionReason(reason: string): string | null {
  return reason.trim().length >= MIN_DECISION_REASON_LENGTH
    ? null
    : `A decision reason of at least ${MIN_DECISION_REASON_LENGTH} characters is required.`;
}

/** Only one appeal may be pending at a time, and only for an active blacklist entry. */
export function canFileAppeal(entry: { active: boolean }, existingAppeals: { status: AppealStatus }[]): boolean {
  return entry.active && !existingAppeals.some((a) => a.status === "PENDING");
}
