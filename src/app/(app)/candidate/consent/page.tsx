import type { Metadata } from "next";
import { grantConsentAction, revokeConsentAction } from "@/app/actions/consent";
import { Badge } from "@/components/ui/badges";
import { ActionForm, CheckboxGroup, SelectField, SubmitButton } from "@/components/ui/form";
import { Card, DataTable, EmptyState, PageHeader, Td } from "@/components/ui/primitives";
import { formatDate, formatDateTime } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { CONSENT_FIELDS, isConsentActive } from "@/server/domain/consent";
import { listConsents, listDisclosures } from "@/server/services/consent.service";
import { listVerifiedOrganizations } from "@/server/services/organization.service";

export const metadata: Metadata = { title: "Sharing & consent" };

const FIELD_LABEL = Object.fromEntries(CONSENT_FIELDS.map((f) => [f.field, f.label]));

export default async function ConsentPage() {
  const user = await requirePageUser(["CANDIDATE"]);
  const [consents, orgs, disclosures] = await Promise.all([listConsents(user.id), listVerifiedOrganizations(), listDisclosures(user.id)]);

  return (
    <>
      <PageHeader
        title="Sharing & consent"
        description="Organizations can only see your other offers if you allow it. Choose exactly what each organization sees and for how long. Only verified offers are ever shared."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Share with an organization">
          <ActionForm action={grantConsentAction}>
            <SelectField
              name="organizationId"
              label="Organization"
              required
              placeholder="Choose a verified organization"
              options={orgs.map((o) => ({ value: o.id, label: o.name }))}
            />
            <CheckboxGroup
              name="fields"
              legend="What may they see?"
              options={CONSENT_FIELDS.map((f) => ({ value: f.field, label: f.label, description: f.description }))}
              defaultValues={["COMPANY_ROLE", "STATUS"]}
            />
            <SelectField
              name="durationDays"
              label="For how long?"
              defaultValue="30"
              options={[
                { value: "7", label: "7 days" },
                { value: "30", label: "30 days" },
                { value: "90", label: "90 days" },
                { value: "0", label: "Until I revoke it" },
              ]}
            />
            <SubmitButton pendingText="Saving…">Save sharing settings</SubmitButton>
          </ActionForm>
        </Card>

        <Card title="Who can see my offers">
          {consents.length === 0 ? (
            <EmptyState>You have not shared your offers with anyone.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-200">
              {consents.map((c) => {
                const active = isConsentActive(c);
                return (
                  <li key={c.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{c.organization.name}</span>
                      {active ? (
                        <Badge tone="green" icon="✔">Active</Badge>
                      ) : (
                        <Badge tone="slate" icon="⊘">{c.revokedAt ? "Revoked" : "Expired"}</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-700">Shares: {c.fields.map((f) => FIELD_LABEL[f]).join(", ")}</p>
                    <p className="text-sm text-slate-600">{c.expiresAt ? `Until ${formatDate(c.expiresAt)}` : "No expiry"}</p>
                    {active && (
                      <ActionForm action={revokeConsentAction.bind(null, c.id)} className="mt-2">
                        <SubmitButton variant="danger" pendingText="Revoking…" aria-label={`Revoke access for ${c.organization.name}`}>
                          Revoke access
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <section className="mt-6" aria-labelledby="access-log">
        <h2 id="access-log" className="mb-3 text-lg font-semibold">
          Access log
        </h2>
        {disclosures.length === 0 ? (
          <EmptyState>No organization has looked up or requested your offers yet.</EmptyState>
        ) : (
          <DataTable caption="Who viewed or requested your offer information" hideCaption headers={["When", "Organization", "Person", "Event"]}>
            {disclosures.map((d) => (
              <tr key={d.id}>
                <Td>{formatDateTime(d.createdAt)}</Td>
                <Td>{d.organizationName}</Td>
                <Td>{d.actorName}</Td>
                <Td>{d.action === "OFFERS_DISCLOSED" ? "Viewed your shared offers" : "Requested access"}</Td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
    </>
  );
}
