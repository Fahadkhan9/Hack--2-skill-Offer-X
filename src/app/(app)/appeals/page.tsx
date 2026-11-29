import type { Metadata } from "next";
import { fileAppealAction } from "@/app/actions/fraud";
import { GenericStatusBadge } from "@/components/ui/badges";
import { ActionForm, SubmitButton, TextAreaField } from "@/components/ui/form";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDate, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { canFileAppeal } from "@/server/domain/blacklist";
import { listOwnBlacklistEntries } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Blacklist & appeals" };

export default async function AppealsPage() {
  const user = await requirePageUser();
  const entries = await listOwnBlacklistEntries(user);
  return (
    <>
      <PageHeader
        title="Blacklist & appeals"
        description="If you or your organization were blacklisted, you can read the decision, the evidence it was based on, and appeal with your explanation."
      />
      {entries.length === 0 ? (
        <EmptyState>There are no blacklist decisions concerning you{user.role === "COMPANY_ADMIN" ? " or your organization" : ""}.</EmptyState>
      ) : (
        <div className="space-y-6">
          {entries.map((entry) => (
            <Card key={entry.id} title={`${entry.subjectType === "ORGANIZATION" ? "Organization" : "Account"} blacklisted on ${formatDate(entry.createdAt)}`}>
              <p className="mb-2">
                <GenericStatusBadge status={entry.active ? "ACTIVE" : "LIFTED"} />
              </p>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="font-semibold">Category</dt>
                  <dd>{humanize(entry.report.category)}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Decision reason</dt>
                  <dd>{entry.reason}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Evidence considered</dt>
                  <dd>{entry.report.evidence}</dd>
                </div>
              </dl>
              {entry.appeals.length > 0 && (
                <>
                  <h3 className="mt-4 font-semibold">Your appeals</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {entry.appeals.map((a) => (
                      <li key={a.id} className="rounded-md border border-slate-200 p-3">
                        <GenericStatusBadge status={a.status} /> <span className="text-slate-600">{formatDate(a.createdAt)}</span>
                        <p className="mt-1">{a.explanation}</p>
                        {a.decisionReason && <p className="mt-1 text-slate-700">Decision: {a.decisionReason}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {canFileAppeal(entry, entry.appeals) && (
                <ActionForm action={fileAppealAction} className="mt-4 space-y-3">
                  <input type="hidden" name="blacklistEntryId" value={entry.id} />
                  <TextAreaField name="explanation" label="Your explanation" required hint="Explain why the decision should be reconsidered and reference any new evidence (at least 30 characters)." />
                  <SubmitButton pendingText="Submitting…">File appeal</SubmitButton>
                </ActionForm>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
