import type { Metadata } from "next";
import { reviewOrganizationAction } from "@/app/actions/fraud";
import { GenericStatusBadge } from "@/components/ui/badges";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/ui/form";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listOrganizationsForReview } from "@/server/services/organization.service";

export const metadata: Metadata = { title: "Organization verification" };

export default async function OrganizationsAdminPage() {
  await requirePageUser(["ADMIN"]);
  const orgs = await listOrganizationsForReview();
  return (
    <>
      <PageHeader
        title="Organization verification"
        description="Confirm each company's identity (registration number, domain ownership, website) before its HR team can issue or verify offers."
      />
      {orgs.length === 0 ? (
        <EmptyState>No organizations registered yet.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {orgs.map((org) => (
            <Card key={org.id} title={org.name} headingLevel={2}>
              <p className="mb-2 flex flex-wrap gap-2">
                <GenericStatusBadge status={org.verificationStatus} />
                {org.blacklisted && <GenericStatusBadge status="BLACKLISTED" />}
              </p>
              <dl className="space-y-1 text-sm">
                <div>
                  <dt className="inline font-semibold">Domain: </dt>
                  <dd className="inline">{org.domain}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Registration no.: </dt>
                  <dd className="inline font-mono">{org.registrationNumber}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Website: </dt>
                  <dd className="inline">{org.website ?? "—"}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Registered: </dt>
                  <dd className="inline">
                    {formatDate(org.createdAt)} · {org._count.members} member(s) · {org._count.offers} offer(s)
                  </dd>
                </div>
                {org.reviewNote && (
                  <div>
                    <dt className="inline font-semibold">Note: </dt>
                    <dd className="inline">{org.reviewNote}</dd>
                  </div>
                )}
              </dl>
              <ActionForm action={reviewOrganizationAction.bind(null, org.id)} className="mt-4 space-y-3">
                <SelectField
                  name="decision"
                  label="Decision"
                  required
                  defaultValue={org.verificationStatus === "VERIFIED" ? "REJECTED" : "VERIFIED"}
                  options={[
                    { value: "VERIFIED", label: "Verify identity" },
                    { value: "REJECTED", label: "Reject / revoke verification" },
                  ]}
                />
                <TextField name="note" label="Review note" required hint="E.g. which records you checked." />
                <SubmitButton pendingText="Saving…" aria-label={`Record decision for ${org.name}`}>
                  Record decision
                </SubmitButton>
              </ActionForm>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
