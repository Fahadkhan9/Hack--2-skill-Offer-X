import type { Metadata } from "next";
import { headers } from "next/headers";
import { LifecycleBadge, VerificationBadge } from "@/components/ui/badges";
import { Card, DefinitionList, Notice, PageHeader } from "@/components/ui/primitives";
import { VerifyLookupForm } from "@/components/verify-lookup-form";
import { formatDate } from "@/lib/format";
import { clientIp } from "@/server/security/client-ip";
import { publicVerifyLimiter } from "@/server/security/rate-limit";
import { verifyPublicOffer } from "@/server/services/offer.service";

export const metadata: Metadata = { title: "Offer verification result", robots: { index: false } };

export default async function VerifyResultPage({ params }: PageProps<"/verify/[publicId]">) {
  const { publicId } = await params;
  const id = decodeURIComponent(publicId).toUpperCase();
  const limit = publicVerifyLimiter.check(clientIp(await headers()));
  const result = limit.allowed ? await verifyPublicOffer(id) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Offer verification result" description={`Offer ID ${id}`} />
      {!limit.allowed ? (
        <Notice tone="warning" title="Too many checks">
          Please wait {limit.retryAfterSeconds} seconds and try again.
        </Notice>
      ) : !result ? (
        <Notice tone="danger" title="No offer found with this ID">
          This offer ID does not exist on OfferTrust. Treat the letter with caution – genuine offers issued or verified through
          OfferTrust always have a valid ID. If you believe the letter is fraudulent, sign in and file a fraud report.
        </Notice>
      ) : (
        <>
          <ResultBanner result={result} />
          <Card title="Offer details">
            <DefinitionList
              items={[
                { term: "Company", value: result.companyName },
                { term: "Role", value: result.roleTitle },
                { term: "Candidate", value: <span aria-label="Masked candidate name">{result.candidateInitials}</span> },
                { term: "Recorded on", value: formatDate(result.issuedAt) },
                { term: "Verification status", value: <VerificationBadge status={result.verificationStatus} /> },
                { term: "Offer status", value: <LifecycleBadge status={result.status} /> },
                {
                  term: "Source",
                  value: result.source === "COMPANY_ISSUED" ? "Issued by the company on OfferTrust" : "Uploaded by the candidate",
                },
                {
                  term: "Digital signature",
                  value: result.signatureValid === null ? "Not applicable" : result.signatureValid ? "Valid ✔" : "INVALID ✖",
                },
              ]}
            />
            <p className="mt-4 text-sm text-slate-600">
              Compensation and personal details are only visible to the candidate, the issuing company, and organizations the candidate
              has explicitly shared them with.
            </p>
          </Card>
        </>
      )}
      <Card title="Check another offer">
        <VerifyLookupForm />
      </Card>
    </div>
  );
}

function ResultBanner({ result }: { result: NonNullable<Awaited<ReturnType<typeof verifyPublicOffer>>> }) {
  if (result.verificationStatus === "VERIFIED" && result.signatureValid !== false) {
    return (
      <Notice tone="success" title="Genuine, verified offer">
        {result.companyName} {result.organizationVerified ? "(a verified organization)" : ""} has confirmed this offer.
      </Notice>
    );
  }
  if (result.verificationStatus === "PENDING_VERIFICATION") {
    return (
      <Notice tone="warning" title="Not yet verified">
        This offer was uploaded by the candidate and is awaiting confirmation from the issuing company.
      </Notice>
    );
  }
  if (result.verificationStatus === "EXPIRED") {
    return (
      <Notice tone="warning" title="Offer expired">
        The acceptance deadline of this offer has passed.
      </Notice>
    );
  }
  return (
    <Notice tone="danger" title="Not a valid offer">
      This offer was rejected during verification{result.signatureValid === false ? " and its signature does not match" : ""}. Do not
      rely on it.
    </Notice>
  );
}
