import type { Metadata } from "next";
import { PlacementStats } from "@/components/placement-stats";
import { LinkButton, PageHeader } from "@/components/ui/primitives";
import { requirePageUser } from "@/server/auth/session";
import { getPlacementStats } from "@/server/services/analytics.service";

export const metadata: Metadata = { title: "Placement dashboard" };

export default async function CoordinatorDashboard() {
  await requirePageUser(["COORDINATOR", "ADMIN"]);
  const stats = await getPlacementStats();
  return (
    <>
      <PageHeader
        title="Placement dashboard"
        description="Placement outcomes and offer integrity across all participating companies. Aggregates only – individual compensation is never shown here."
        actions={<LinkButton href="/insights" variant="secondary">Compensation bands</LinkButton>}
      />
      <PlacementStats stats={stats} />
    </>
  );
}
