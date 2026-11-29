import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { decideReportAction, startInvestigationAction } from "@/app/actions/fraud";
import { GenericStatusBadge, RiskBadge, VerificationBadge } from "@/components/ui/badges";
import { ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/ui/form";
import { Card, DefinitionList, Notice, PageHeader } from "@/components/ui/primitives";
import { formatDateTime, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { getEntityAuditTrail } from "@/server/services/audit.service";
import { getReport } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Fraud investigation" };

export default async function ReportDetailPage({ params }: PageProps<"/admin/reports/[id]">) {
  await requirePageUser(["ADMIN"]);
  const { id } = await params;
  const [report, trail] = await Promise.all([
    getReport(id).catch((error) => {
      if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
      throw error;
    }),
    getEntityAuditTrail("FRAUD_REPORT", id),
  ]);
  const subject = report.subjectType === "ORGANIZATION" ? report.subjectOrg : report.subjectUser;

  return (
    <>
      <PageHeader title={`Investigation: ${humanize(report.category)}`} description={`Filed ${formatDateTime(report.createdAt)} by ${report.reporter.name}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Report">
            <DefinitionList
              items={[
                { term: "Status", value: <GenericStatusBadge status={report.status} /> },
                { term: "Subject", value: `${subject?.name ?? "—"} (${humanize(report.subjectType)})` },
                { term: "Reporter", value: `${report.reporter.name} – ${humanize(report.reporter.role)}` },
                { term: "Reviewer", value: report.reviewer?.name ?? "Unassigned" },
              ]}
            />
            <h3 className="mt-4 font-semibold">Description</h3>
            <p className="whitespace-pre-wrap text-slate-800">{report.description}</p>
            <h3 className="mt-4 font-semibold">Evidence</h3>
            <p className="whitespace-pre-wrap text-slate-800">{report.evidence}</p>
            {report.investigationNotes && (
              <>
                <h3 className="mt-4 font-semibold">Investigation notes</h3>
                <p className="whitespace-pre-wrap text-slate-800">{report.investigationNotes}</p>
              </>
            )}
            {report.decisionReason && (
              <Notice tone={report.status === "UPHELD" ? "danger" : "info"} title={`Decision: ${humanize(report.status)}`}>
                {report.decisionReason}
              </Notice>
            )}
          </Card>

          {report.offer && (
            <Card title="Reported offer">
              <p className="mb-2">
                <Link href={`/offers/${report.offer.id}`} className="font-mono font-semibold text-brand-700 underline">
                  {report.offer.publicId}
                </Link>{" "}
                – {report.offer.roleTitle} at {report.offer.companyName}
              </p>
              <p className="flex flex-wrap gap-2">
                <VerificationBadge status={report.offer.verificationStatus} />
                <RiskBadge score={report.offer.aiRiskScore} />
              </p>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {report.status === "OPEN" && (
            <Card title="1. Start investigation">
              <ActionForm action={startInvestigationAction.bind(null, report.id)}>
                <TextAreaField name="notes" label="Investigation notes" required hint="What will you check? (at least 10 characters)" />
                <SubmitButton pendingText="Starting…">Start investigation</SubmitButton>
              </ActionForm>
            </Card>
          )}
          {(report.status === "OPEN" || report.status === "UNDER_REVIEW") && (
            <Card title={report.status === "OPEN" ? "Or dismiss" : "2. Decide"}>
              <ActionForm action={decideReportAction.bind(null, report.id)}>
                <SelectField
                  name="decision"
                  label="Outcome"
                  required
                  options={
                    report.status === "UNDER_REVIEW"
                      ? [
                          { value: "UPHELD", label: "Upheld – fraud confirmed" },
                          { value: "DISMISSED", label: "Dismissed – not supported by evidence" },
                        ]
                      : [{ value: "DISMISSED", label: "Dismissed – not supported by evidence" }]
                  }
                />
                <TextAreaField name="reason" label="Reason for the decision" required hint="Recorded permanently and shared with the parties (at least 20 characters)." />
                {report.status === "UNDER_REVIEW" && (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="blacklist" className="mt-0.5 size-4 accent-red-700" />
                    <span>
                      Blacklist <strong>{subject?.name}</strong> (only applies when upheld). They will be notified and can appeal.
                    </span>
                  </label>
                )}
                <SubmitButton variant="danger" pendingText="Recording…">
                  Record decision
                </SubmitButton>
              </ActionForm>
            </Card>
          )}
          {report.blacklistEntry && (
            <Card title="Blacklist entry">
              <p className="text-sm">
                {report.blacklistEntry.active ? "Active" : "Lifted"} · {report.blacklistEntry.appeals.length} appeal(s)
              </p>
            </Card>
          )}
          <Card title="Audit trail">
            <ol className="space-y-2 text-sm">
              {trail.map((e) => (
                <li key={e.id}>
                  <span className="font-semibold">{humanize(e.action)}</span> – {e.actor?.name ?? "System"}, {formatDateTime(e.createdAt)}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
