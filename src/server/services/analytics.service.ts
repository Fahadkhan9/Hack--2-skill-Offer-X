import "server-only";
import { db } from "@/server/db";
import { compareToGroup, MIN_GROUP_SIZE, toWholeNumber, type CompensationGroup } from "@/server/domain/analytics";

/**
 * Transparency dashboard data. Only VERIFIED offers count, and compensation figures are
 * only ever returned as aggregates over groups of at least MIN_GROUP_SIZE offers.
 */

type GroupRow = Record<keyof CompensationGroup, unknown>;

/** Percentiles computed in the database; groups below the k-anonymity threshold never leave Postgres. */
async function getCompensationGroups(): Promise<{ groups: CompensationGroup[]; suppressedGroups: number }> {
  const [rows, suppressed] = await Promise.all([
    db.$queryRaw<GroupRow[]>`
      SELECT "companyName", "roleTitle",
             COUNT(*) AS "offers",
             percentile_cont(0.5)  WITHIN GROUP (ORDER BY "ctc")      AS "medianCtc",
             percentile_cont(0.25) WITHIN GROUP (ORDER BY "ctc")      AS "p25Ctc",
             percentile_cont(0.75) WITHIN GROUP (ORDER BY "ctc")      AS "p75Ctc",
             percentile_cont(0.5)  WITHIN GROUP (ORDER BY "fixedPay") AS "medianFixed"
      FROM "Offer"
      WHERE "verificationStatus" = 'VERIFIED'
      GROUP BY "companyName", "roleTitle"
      HAVING COUNT(*) >= ${MIN_GROUP_SIZE}
      ORDER BY "medianCtc" DESC
      LIMIT 100`,
    db.$queryRaw<{ count: unknown }[]>`
      SELECT COUNT(*) AS "count" FROM (
        SELECT 1 FROM "Offer" WHERE "verificationStatus" = 'VERIFIED'
        GROUP BY "companyName", "roleTitle" HAVING COUNT(*) < ${MIN_GROUP_SIZE}
      ) AS small_groups`,
  ]);
  return {
    groups: rows.map((r) => ({
      companyName: String(r.companyName),
      roleTitle: String(r.roleTitle),
      offers: toWholeNumber(r.offers),
      medianCtc: toWholeNumber(r.medianCtc),
      p25Ctc: toWholeNumber(r.p25Ctc),
      p75Ctc: toWholeNumber(r.p75Ctc),
      medianFixed: toWholeNumber(r.medianFixed),
    })),
    suppressedGroups: toWholeNumber(suppressed[0]?.count),
  };
}

export async function getTransparencyOverview() {
  const [byCompanyRole, compensation, totals] = await Promise.all([
    db.offer.groupBy({
      by: ["companyName", "roleTitle"],
      where: { verificationStatus: "VERIFIED" },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 50,
    }),
    getCompensationGroups(),
    db.offer.groupBy({ by: ["verificationStatus"], _count: { _all: true } }),
  ]);
  return {
    verifiedListings: byCompanyRole.map((row) => ({ companyName: row.companyName, roleTitle: row.roleTitle, offers: row._count._all })),
    compensation: compensation.groups,
    suppressedGroups: compensation.suppressedGroups,
    minGroupSize: MIN_GROUP_SIZE,
    totals: Object.fromEntries(totals.map((t) => [t.verificationStatus, t._count._all])) as Record<string, number>,
  };
}

/** Compares each of the candidate's verified offers against the anonymized market band for the same company/role. */
export async function getCandidateComparison(candidateId: string) {
  const [mine, overview] = await Promise.all([
    db.offer.findMany({
      where: { candidateId, verificationStatus: "VERIFIED" },
      select: { id: true, publicId: true, companyName: true, roleTitle: true, ctc: true },
    }),
    getTransparencyOverview(),
  ]);
  const byKey = new Map(overview.compensation.map((g) => [`${g.companyName}|${g.roleTitle}`, g]));
  const byRole = new Map<string, (typeof overview.compensation)[number]>();
  for (const g of overview.compensation) if (!byRole.has(g.roleTitle)) byRole.set(g.roleTitle, g);
  return {
    overview,
    comparisons: mine.map((offer) => {
      const group = byKey.get(`${offer.companyName}|${offer.roleTitle}`) ?? byRole.get(offer.roleTitle) ?? null;
      return { offer, group, position: group ? compareToGroup(offer.ctc, group) : null };
    }),
  };
}

/** Placement coordinator / admin dashboard: counts only, no individual compensation. */
export async function getPlacementStats() {
  const [lifecycle, verification, candidates, placedCandidates, organizations, openReports, activeBlacklist, highRisk] = await Promise.all([
    db.offer.groupBy({ by: ["status"], where: { verificationStatus: "VERIFIED" }, _count: { _all: true } }),
    db.offer.groupBy({ by: ["verificationStatus"], _count: { _all: true } }),
    db.user.count({ where: { role: "CANDIDATE" } }),
    db.offer.findMany({ where: { verificationStatus: "VERIFIED", status: { in: ["ACCEPTED", "JOINED"] } }, distinct: ["candidateId"], select: { candidateId: true } }),
    db.organization.groupBy({ by: ["verificationStatus"], _count: { _all: true } }),
    db.fraudReport.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
    db.blacklistEntry.count({ where: { active: true } }),
    db.offer.count({ where: { verificationStatus: "PENDING_VERIFICATION", aiRiskScore: { gte: 60 } } }),
  ]);
  const toRecord = <K extends string>(rows: { _count: { _all: number } }[], key: K) =>
    Object.fromEntries(rows.map((r) => [(r as unknown as Record<K, string>)[key], r._count._all])) as Record<string, number>;
  return {
    lifecycle: toRecord(lifecycle, "status"),
    verification: toRecord(verification, "verificationStatus"),
    organizations: toRecord(organizations, "verificationStatus"),
    candidates,
    placedCandidates: placedCandidates.length,
    openReports,
    activeBlacklist,
    highRiskPending: highRisk,
  };
}
