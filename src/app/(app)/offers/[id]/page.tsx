import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { reviewOfferAction, updateOfferStatusAction } from "@/app/actions/offers";
import { LifecycleBadge, RiskBadge, VerificationBadge } from "@/components/ui/badges";
import { ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/ui/form";
import { Card, DefinitionList, LinkButton, Notice, PageHeader } from "@/components/ui/primitives";
import { formatDate, formatDateTime, formatInr, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { allowedNextStatuses } from "@/server/domain/offer-status";
import { AppError } from "@/server/errors";
import { getEntityAuditTrail } from "@/server/services/audit.service";
import { getOfferDetail } from "@/server/services/offer.service";

export const metadata: Metadata = { title: "Offer details" };

async function loadOffer(user: Awaited<ReturnType<typeof requirePageUser>>, id: string) {
  try {
    return await getOfferDetail(user, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
}

export default async function OfferDetailPage({ params, searchParams }: PageProps<"/offers/[id]">) {
  const user = await requirePageUser();
  const { id } = await params;
  const query = await searchParams;
  const [{ offer, signatureValid, permissions, riskFlags }, trail] = await Promise.all([
    loadOffer(user, id),
    getEntityAuditTrail("OFFER", id),
  ]);
  const isReviewer = user.role !== "CANDIDATE";
  const nextStatuses = permissions.updateLifecycle ? allowedNextStatuses(offer.status, user.role) : [];
  const frozen = offer.verificationStatus === "REJECTED" || offer.verificationStatus === "EXPIRED";
  const hasDocument = Boolean(offer.document) || offer.source === "COMPANY_ISSUED";

  return (
    <>
      <PageHeader
        title={`${offer.roleTitle} at ${offer.companyName}`}
        description={`Offer ID ${offer.publicId}`}
        actions={
          <>
            {hasDocument && (
              <a className="inline-flex items-center rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-100" href={`/api/offers/${offer.id}/document`} target="_blank" rel="noopener">
                {offer.source === "COMPANY_ISSUED" ? "Download signed letter (PDF)" : "Open uploaded letter"}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            <LinkButton href={`/verify/${offer.publicId}`} variant="secondary">
              Public verification page
            </LinkButton>
            <LinkButton href={`/reports/new?offer=${offer.publicId}`} variant="secondary">
              Report this offer
            </LinkButton>
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {query.submitted && (
          <Notice tone="success" title="Offer submitted">
            Your letter was stored securely and sent to {offer.organization ? offer.organization.name : "the administrators"} for verification.
            You will be notified when it is reviewed.
          </Notice>
        )}
        {query.issued && <Notice tone="success" title="Offer issued">The offer is digitally signed and the candidate has been notified.</Notice>}
        {offer.verificationStatus === "REJECTED" && offer.rejectionReason && (
          <Notice tone="danger" title="Offer rejected">
            {offer.rejectionReason}
          </Notice>
        )}
        {!offer.organization && offer.source === "CANDIDATE_UPLOADED" && (
          <Notice tone="warning" title="Company not registered on OfferTrust">
            This company is not a verified organization, so an administrator will review the letter.
          </Notice>
        )}
        {offer.candidate.blacklisted && isReviewer && (
          <Notice tone="danger" title="Candidate is blacklisted">
            This candidate was blacklisted after a verified fraud investigation.
          </Notice>
        )}
        {offer.organization?.blacklisted && <Notice tone="danger" title="Company is blacklisted">This organization was blacklisted after a verified fraud investigation.</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Offer details">
            <DefinitionList
              items={[
                { term: "Candidate", value: `${offer.candidate.name} (${offer.candidate.email})` },
                { term: "Company", value: offer.companyName },
                { term: "Role", value: offer.roleTitle },
                { term: "Location", value: offer.location ?? "—" },
                { term: "Total CTC (annual)", value: formatInr(offer.ctc) },
                { term: "Fixed pay", value: formatInr(offer.fixedPay) },
                { term: "Variable pay", value: formatInr(offer.variablePay) },
                { term: "Joining date", value: formatDate(offer.joiningDate) },
                { term: "Respond by", value: formatDate(offer.validUntil) },
                { term: "Verification", value: <VerificationBadge status={offer.verificationStatus} /> },
                { term: "Offer status", value: <LifecycleBadge status={offer.status} /> },
                { term: "Source", value: offer.source === "COMPANY_ISSUED" ? `Issued by ${offer.issuedBy?.name ?? "the company"}` : "Uploaded by candidate" },
                {
                  term: "Digital signature",
                  value: signatureValid === null ? "Not applicable (uploaded letter)" : signatureValid ? "Valid ✔" : "INVALID ✖ – terms were altered",
                },
                { term: "Reviewed by", value: offer.reviewedBy ? `${offer.reviewedBy.name}, ${formatDate(offer.reviewedAt)}` : "Not yet reviewed" },
              ]}
            />
          </Card>

          {isReviewer && offer.source === "CANDIDATE_UPLOADED" && (
            <Card title="Authenticity & fraud analysis">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <RiskBadge score={offer.aiRiskScore} />
                {offer.duplicateOf && (
                  <span className="text-sm">
                    Possible duplicate of{" "}
                    <Link className="font-mono text-brand-700 underline" href={`/offers/${offer.duplicateOf.id}`}>
                      {offer.duplicateOf.publicId}
                    </Link>
                  </span>
                )}
              </div>
              {offer.aiSummary && <p className="mb-3 text-slate-800">{offer.aiSummary}</p>}
              {riskFlags.length === 0 ? (
                <p className="text-slate-700">No risk signals were found.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
                  {riskFlags.map((flag, i) => (
                    <li key={`${flag.code}-${i}`}>
                      <span className="font-semibold">{flag.code === "AI_SIGNAL" ? "AI" : humanize(flag.severity)}:</span> {flag.message}
                    </li>
                  ))}
                </ul>
              )}
              {offer.document && (
                <p className="mt-3 break-all text-xs text-slate-600">
                  File: {offer.document.fileName} · {(offer.document.sizeBytes / 1024).toFixed(0)} KB · SHA-256 {offer.document.sha256}
                </p>
              )}
              <p className="mt-3 text-sm text-slate-600">The risk score is advisory. A human reviewer always makes the verification decision.</p>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {permissions.review && (
            <Card title="Verify this letter">
              <ActionForm action={reviewOfferAction.bind(null, offer.id)}>
                <SelectField
                  name="decision"
                  label="Decision"
                  required
                  placeholder="Choose…"
                  options={[
                    { value: "VERIFY", label: "Genuine – mark as verified" },
                    { value: "REJECT", label: "Not genuine – reject" },
                  ]}
                />
                <TextAreaField name="reason" label="Reason / notes" hint="Required when rejecting. Shared with the candidate." />
                <SubmitButton pendingText="Saving…">Record decision</SubmitButton>
              </ActionForm>
            </Card>
          )}

          {permissions.updateLifecycle && (
            <Card title="Update offer status">
              <p className="mb-3 text-sm text-slate-700">
                Current status: <LifecycleBadge status={offer.status} />.{" "}
                {user.role === "CANDIDATE"
                  ? "Tell the company whether you accept or decline this offer. The company confirms when you have joined."
                  : "Withdraw the offer, or confirm that the candidate has joined once they accept."}{" "}
                This is separate from verification, which confirms the letter is genuine.
              </p>
              {frozen ? (
                <p className="text-slate-700">This offer is {humanize(offer.verificationStatus).toLowerCase()} and can no longer change.</p>
              ) : nextStatuses.length === 0 ? (
                <p className="text-slate-700">No further status changes are available to you.</p>
              ) : (
                <ActionForm action={updateOfferStatusAction.bind(null, offer.id)}>
                  <SelectField
                    name="status"
                    label="New status"
                    required
                    placeholder="Choose…"
                    options={nextStatuses.map((s) => ({ value: s, label: humanize(s) }))}
                  />
                  <SubmitButton pendingText="Updating…">Update status</SubmitButton>
                </ActionForm>
              )}
            </Card>
          )}

          <Card title="Audit trail">
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {trail.map((entry) => (
                <li key={entry.id}>
                  <p className="text-sm font-semibold text-slate-900">{humanize(entry.action)}</p>
                  <p className="text-xs text-slate-600">
                    {formatDateTime(entry.createdAt)} · {entry.actor?.name ?? "System"}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500" title="Hash-chained entry ID">
                    #{entry.hash.slice(0, 12)}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
