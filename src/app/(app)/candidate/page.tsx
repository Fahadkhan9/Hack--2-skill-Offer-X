import type { Metadata } from "next";
import { OfferTable } from "@/components/offer-table";
import { Card, LinkButton, PageHeader, StatTile } from "@/components/ui/primitives";
import { formatLpa } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { getCandidateComparison } from "@/server/services/analytics.service";
import { listCandidateOffers } from "@/server/services/offer.service";

export const metadata: Metadata = { title: "My offers" };

const POSITION_TEXT = { BELOW: "below the typical range", WITHIN: "within the typical range", ABOVE: "above the typical range" };

export default async function CandidateDashboard() {
  const user = await requirePageUser(["CANDIDATE"]);
  const [offers, comparison] = await Promise.all([listCandidateOffers(user.id), getCandidateComparison(user.id)]);
  const verified = offers.filter((o) => o.verificationStatus === "VERIFIED");
  const best = verified.reduce<number>((max, o) => Math.max(max, o.ctc), 0);

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="All your offers in one place: verified details, status tracking, and who can see them."
        actions={
          <>
            <LinkButton href="/candidate/offers/new">Upload an offer letter</LinkButton>
            <LinkButton href="/candidate/consent" variant="secondary">
              Manage sharing
            </LinkButton>
          </>
        }
      />
      <dl className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Total offers" value={offers.length} />
        <StatTile label="Verified" value={verified.length} />
        <StatTile label="Pending verification" value={offers.filter((o) => o.verificationStatus === "PENDING_VERIFICATION").length} />
        <StatTile label="Best verified CTC" value={best ? formatLpa(best) : "—"} />
      </dl>

      <OfferTable caption="My offers" offers={offers} empty="No offers yet. Upload an offer letter, or ask the company to issue it through OfferTrust." />

      <Card title="How do my offers compare?" className="mt-6">
        {comparison.comparisons.length === 0 ? (
          <p className="text-slate-700">Once an offer is verified, you will see how it compares with other verified offers for the same role.</p>
        ) : (
          <ul className="space-y-2">
            {comparison.comparisons.map(({ offer, group, position }) => (
              <li key={offer.id} className="text-slate-800">
                <span className="font-semibold">
                  {offer.companyName} – {offer.roleTitle}
                </span>
                {": "}
                {formatLpa(offer.ctc)}
                {group && position ? (
                  <>
                    {" "}
                    is {POSITION_TEXT[position]} ({formatLpa(group.p25Ctc)} – {formatLpa(group.p75Ctc)}, median {formatLpa(group.medianCtc)}, based on{" "}
                    {group.offers} verified offers for {group.roleTitle}).
                  </>
                ) : (
                  " – not enough verified offers for this role yet to compare anonymously."
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
