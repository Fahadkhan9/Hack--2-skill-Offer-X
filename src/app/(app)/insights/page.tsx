import type { Metadata } from "next";
import { CompensationChart } from "@/components/compensation-chart";
import { Card, DataTable, EmptyState, PageHeader, StatTile, Td } from "@/components/ui/primitives";
import { formatLpa } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { getTransparencyOverview } from "@/server/services/analytics.service";

export const metadata: Metadata = { title: "Transparency dashboard" };

export default async function InsightsPage() {
  await requirePageUser();
  const data = await getTransparencyOverview();

  return (
    <>
      <PageHeader
        title="Transparency dashboard"
        description={`Verified offers by company and role, and anonymized compensation bands. Bands are only shown for groups with at least ${data.minGroupSize} verified offers, so no individual's pay can be identified.`}
      />
      <dl className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Verified offers" value={data.totals.VERIFIED ?? 0} />
        <StatTile label="Pending verification" value={data.totals.PENDING_VERIFICATION ?? 0} />
        <StatTile label="Rejected (fake / invalid)" value={data.totals.REJECTED ?? 0} />
        <StatTile label="Expired" value={data.totals.EXPIRED ?? 0} />
      </dl>

      <Card title="Compensation comparison (verified offers)" className="mb-6">
        {data.compensation.length === 0 ? (
          <EmptyState>Not enough verified offers yet to show anonymized compensation bands.</EmptyState>
        ) : (
          <>
            <CompensationChart groups={data.compensation} />
            <div className="mt-4">
              <DataTable caption="Compensation bands by company and role" hideCaption headers={["Company", "Role", "Verified offers", "25th percentile", "Median CTC", "75th percentile", "Median fixed"]}>
                {data.compensation.map((g) => (
                  <tr key={`${g.companyName}-${g.roleTitle}`}>
                    <Td>{g.companyName}</Td>
                    <Td>{g.roleTitle}</Td>
                    <Td>{g.offers}</Td>
                    <Td>{formatLpa(g.p25Ctc)}</Td>
                    <Td className="font-semibold">{formatLpa(g.medianCtc)}</Td>
                    <Td>{formatLpa(g.p75Ctc)}</Td>
                    <Td>{formatLpa(g.medianFixed)}</Td>
                  </tr>
                ))}
              </DataTable>
            </div>
          </>
        )}
        {data.suppressedGroups > 0 && (
          <p className="mt-3 text-sm text-slate-600">
            {data.suppressedGroups} company/role group(s) are hidden because they have fewer than {data.minGroupSize} verified offers.
          </p>
        )}
      </Card>

      {data.verifiedListings.length === 0 ? (
        <EmptyState>No verified offers yet.</EmptyState>
      ) : (
        <DataTable caption="Verified offers by company and role" headers={["Company", "Role", "Verified offers"]}>
          {data.verifiedListings.map((row) => (
            <tr key={`${row.companyName}-${row.roleTitle}`}>
              <Td>{row.companyName}</Td>
              <Td>{row.roleTitle}</Td>
              <Td>{row.offers}</Td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
