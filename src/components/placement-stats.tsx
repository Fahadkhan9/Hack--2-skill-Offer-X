import { DataTable, StatTile, Td } from "@/components/ui/primitives";
import { humanize } from "@/lib/format";
import type { getPlacementStats } from "@/server/services/analytics.service";

const LIFECYCLE = ["OFFERED", "ACCEPTED", "DECLINED", "WITHDRAWN", "JOINED"];
const VERIFICATION = ["VERIFIED", "PENDING_VERIFICATION", "REJECTED", "EXPIRED"];

/** Aggregate placement and integrity metrics shared by the coordinator and admin dashboards. */
export function PlacementStats({ stats }: { stats: Awaited<ReturnType<typeof getPlacementStats>> }) {
  const placementRate = stats.candidates ? Math.round((stats.placedCandidates / stats.candidates) * 100) : 0;
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Registered candidates" value={stats.candidates} />
        <StatTile label="Placed (accepted / joined)" value={stats.placedCandidates} hint={`${placementRate}% placement rate`} />
        <StatTile label="Open fraud investigations" value={stats.openReports} />
        <StatTile label="High-risk letters pending" value={stats.highRiskPending} hint="Fraud risk ≥ 60/100" />
      </dl>
      <div className="grid gap-6 md:grid-cols-2">
        <DataTable caption="Verified offers by status" headers={["Status", "Offers"]}>
          {LIFECYCLE.map((s) => (
            <tr key={s}>
              <Td>{humanize(s)}</Td>
              <Td>{stats.lifecycle[s] ?? 0}</Td>
            </tr>
          ))}
        </DataTable>
        <DataTable caption="All offers by verification status" headers={["Verification", "Offers"]}>
          {VERIFICATION.map((s) => (
            <tr key={s}>
              <Td>{humanize(s)}</Td>
              <Td>{stats.verification[s] ?? 0}</Td>
            </tr>
          ))}
        </DataTable>
      </div>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Verified organizations" value={stats.organizations.VERIFIED ?? 0} />
        <StatTile label="Organizations pending" value={stats.organizations.PENDING ?? 0} />
        <StatTile label="Active blacklist entries" value={stats.activeBlacklist} />
        <StatTile label="Rejected offers" value={stats.verification.REJECTED ?? 0} />
      </dl>
    </div>
  );
}
