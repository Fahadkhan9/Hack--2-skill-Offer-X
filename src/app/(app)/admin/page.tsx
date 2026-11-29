import type { Metadata } from "next";
import { PlacementStats } from "@/components/placement-stats";
import { LinkButton, Notice, PageHeader } from "@/components/ui/primitives";
import { requirePageUser } from "@/server/auth/session";
import { getPlacementStats } from "@/server/services/analytics.service";
import { verifyAuditChain } from "@/server/services/audit.service";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverview() {
  await requirePageUser(["ADMIN"]);
  const [stats, chain] = await Promise.all([getPlacementStats(), verifyAuditChain()]);
  return (
    <>
      <PageHeader
        title="Admin overview"
        description="Platform integrity at a glance."
        actions={
          <>
            <LinkButton href="/admin/organizations">Verify organizations</LinkButton>
            <LinkButton href="/admin/reports" variant="secondary">
              Fraud investigations
            </LinkButton>
          </>
        }
      />
      <div className="mb-6">
        {chain.valid ? (
          <Notice tone="success" title="Audit trail intact">
            All {chain.checked} hash-chained audit entries verified – no record has been altered or deleted.
          </Notice>
        ) : (
          <Notice tone="danger" title="Audit trail tampering detected">
            The hash chain breaks at entry #{chain.brokenAtId}. Investigate immediately.
          </Notice>
        )}
      </div>
      <PlacementStats stats={stats} />
    </>
  );
}
