import type { Metadata } from "next";
import { OfferTable } from "@/components/offer-table";
import { Notice, PageHeader } from "@/components/ui/primitives";
import { requirePageUser } from "@/server/auth/session";
import { listPendingReviews } from "@/server/services/offer.service";

export const metadata: Metadata = { title: "Verification queue" };

export default async function ReviewQueuePage() {
  const user = await requirePageUser(["HR", "COMPANY_ADMIN", "ADMIN"]);
  const pending = await listPendingReviews(user);
  return (
    <>
      <PageHeader
        title="Verification queue"
        description={
          user.role === "ADMIN"
            ? "All candidate-submitted letters awaiting verification, highest fraud risk first."
            : "Letters candidates submitted claiming your organization issued them – highest fraud risk first. Open one to verify or reject it."
        }
      />
      {user.role !== "ADMIN" && !user.organizationVerified ? (
        <Notice tone="warning">Your organization must be verified before you can review letters.</Notice>
      ) : (
        <OfferTable caption="Offers awaiting verification" offers={pending} showCandidate showRisk empty="Nothing to verify right now." />
      )}
    </>
  );
}
