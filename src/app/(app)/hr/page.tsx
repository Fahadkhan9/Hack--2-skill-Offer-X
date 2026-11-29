import type { Metadata } from "next";
import { OfferTable } from "@/components/offer-table";
import { LinkButton, Notice, PageHeader, StatTile } from "@/components/ui/primitives";
import { ORG_ROLES, requirePageUser } from "@/server/auth/session";
import { listOrganizationOffers } from "@/server/services/offer.service";

export const metadata: Metadata = { title: "Organization offers" };

export default async function HrDashboard() {
  const user = await requirePageUser(ORG_ROLES);
  const offers = user.organizationId ? await listOrganizationOffers(user.organizationId) : [];
  const count = (predicate: (o: (typeof offers)[number]) => boolean) => offers.filter(predicate).length;

  return (
    <>
      <PageHeader
        title="Organization offers"
        description="Authentic records of every offer your organization issued or verified, with live status tracking."
        actions={
          user.organizationVerified ? (
            <>
              <LinkButton href="/hr/offers/new">Issue an offer</LinkButton>
              <LinkButton href="/review" variant="secondary">
                Verification queue
              </LinkButton>
            </>
          ) : undefined
        }
      />
      {!user.organizationVerified && (
        <div className="mb-6">
          <Notice tone="warning" title="Organization verification pending">
            An administrator is verifying your organization&apos;s identity. Until then you cannot issue offers, verify letters or look up
            candidates. See the Organization page for details.
          </Notice>
        </div>
      )}
      <dl className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Offers on record" value={offers.length} />
        <StatTile label="Awaiting your verification" value={count((o) => o.verificationStatus === "PENDING_VERIFICATION")} />
        <StatTile label="Accepted" value={count((o) => o.status === "ACCEPTED")} />
        <StatTile label="Joined" value={count((o) => o.status === "JOINED")} />
      </dl>
      <OfferTable caption="Offers linked to your organization" offers={offers} showCandidate showRisk empty="No offers yet. Issue your first official offer." />
    </>
  );
}
