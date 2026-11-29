import Link from "next/link";
import type { OfferStatus, VerificationStatus } from "@/generated/prisma/enums";
import { LifecycleBadge, RiskBadge, VerificationBadge } from "@/components/ui/badges";
import { DataTable, EmptyState, Td } from "@/components/ui/primitives";
import { formatDate, formatInr } from "@/lib/format";

export interface OfferRow {
  id: string;
  publicId: string;
  companyName: string;
  roleTitle: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  status: OfferStatus;
  verificationStatus: VerificationStatus;
  aiRiskScore: number | null;
  createdAt: Date;
  candidate?: { name: string };
}

/** The one offer table used by every portal; optional columns adapt it to the viewer. */
export function OfferTable({
  caption,
  offers,
  showCandidate = false,
  showRisk = false,
  empty,
}: {
  caption: string;
  offers: OfferRow[];
  showCandidate?: boolean;
  showRisk?: boolean;
  empty: string;
}) {
  if (offers.length === 0) return <EmptyState>{empty}</EmptyState>;
  const headers = [
    "Offer",
    ...(showCandidate ? ["Candidate"] : []),
    "Company & role",
    "CTC",
    "Fixed",
    "Variable",
    "Verification",
    "Status",
    ...(showRisk ? ["Fraud risk"] : []),
    "Recorded",
  ];
  return (
    <DataTable caption={caption} headers={headers}>
      {offers.map((offer) => (
        <tr key={offer.id} className="hover:bg-slate-50">
          <Td>
            <Link href={`/offers/${offer.id}`} className="font-mono font-semibold text-brand-700 underline">
              {offer.publicId}
            </Link>
          </Td>
          {showCandidate && <Td>{offer.candidate?.name ?? "—"}</Td>}
          <Td>
            <span className="font-medium">{offer.companyName}</span>
            <br />
            <span className="text-slate-600">{offer.roleTitle}</span>
          </Td>
          <Td className="whitespace-nowrap">{formatInr(offer.ctc)}</Td>
          <Td className="whitespace-nowrap">{formatInr(offer.fixedPay)}</Td>
          <Td className="whitespace-nowrap">{formatInr(offer.variablePay)}</Td>
          <Td>
            <VerificationBadge status={offer.verificationStatus} />
          </Td>
          <Td>
            <LifecycleBadge status={offer.status} />
          </Td>
          {showRisk && (
            <Td>
              <RiskBadge score={offer.aiRiskScore} />
            </Td>
          )}
          <Td className="whitespace-nowrap">{formatDate(offer.createdAt)}</Td>
        </tr>
      ))}
    </DataTable>
  );
}
