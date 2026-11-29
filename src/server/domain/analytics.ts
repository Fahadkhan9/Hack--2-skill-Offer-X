/**
 * Compensation analytics with k-anonymity: a company/role group is only reported when it
 * contains at least MIN_GROUP_SIZE verified offers, so no individual's salary can be inferred.
 * Aggregation itself runs in Postgres (see analytics.service.ts); these are the shared rules.
 */

export const MIN_GROUP_SIZE = 3;

export interface CompensationGroup {
  companyName: string;
  roleTitle: string;
  offers: number;
  medianCtc: number;
  p25Ctc: number;
  p75Ctc: number;
  medianFixed: number;
}

/** Where a candidate's CTC sits relative to a group: below / within / above the interquartile range. */
export function compareToGroup(ctc: number, group: Pick<CompensationGroup, "p25Ctc" | "p75Ctc">): "BELOW" | "WITHIN" | "ABOVE" {
  if (ctc < group.p25Ctc) return "BELOW";
  if (ctc > group.p75Ctc) return "ABOVE";
  return "WITHIN";
}

/** Postgres returns numerics/bigints as strings or bigints over the wire; normalize to whole numbers. */
export function toWholeNumber(value: unknown): number {
  const n = typeof value === "bigint" ? Number(value) : Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
}
