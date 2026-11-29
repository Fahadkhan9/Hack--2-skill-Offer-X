import type { Metadata } from "next";
import Link from "next/link";
import { decideAppealAction } from "@/app/actions/fraud";
import { GenericStatusBadge } from "@/components/ui/badges";
import { ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/ui/form";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listPendingAppeals } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Appeals" };

export default async function AdminAppealsPage() {
  await requirePageUser(["ADMIN"]);
  const appeals = await listPendingAppeals();
  return (
    <>
      <PageHeader title="Appeals" description="Re-review blacklist decisions. Granting an appeal lifts the blacklist; every decision is recorded with its reason." />
      {appeals.length === 0 ? (
        <EmptyState>No appeals.</EmptyState>
      ) : (
        <div className="space-y-4">
          {appeals.map((a) => {
            const subject = a.blacklistEntry.subjectOrg?.name ?? a.blacklistEntry.subjectUser?.name;
            return (
              <Card key={a.id} title={`Appeal by ${a.appellant.name} (${subject})`}>
                <p className="mb-2 flex items-center gap-2 text-sm">
                  <GenericStatusBadge status={a.status} /> filed {formatDate(a.createdAt)}
                </p>
                <p className="text-sm">
                  <span className="font-semibold">Original reason:</span> {a.blacklistEntry.reason}{" "}
                  <Link className="text-brand-700 underline" href={`/admin/reports/${a.blacklistEntry.reportId}`}>
                    View investigation
                  </Link>
                </p>
                <p className="mt-2 whitespace-pre-wrap text-slate-800">
                  <span className="font-semibold">Explanation:</span> {a.explanation}
                </p>
                {a.status === "PENDING" ? (
                  <ActionForm action={decideAppealAction.bind(null, a.id)} className="mt-4 space-y-3">
                    <SelectField
                      name="decision"
                      label="Decision"
                      required
                      options={[
                        { value: "GRANTED", label: "Grant – lift the blacklist" },
                        { value: "DENIED", label: "Deny – keep the blacklist" },
                      ]}
                    />
                    <TextAreaField name="reason" label="Reason" required hint="At least 20 characters; shared with the appellant." />
                    <SubmitButton pendingText="Saving…">Record decision</SubmitButton>
                  </ActionForm>
                ) : (
                  <p className="mt-2 text-sm text-slate-700">Decision: {a.decisionReason}</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
