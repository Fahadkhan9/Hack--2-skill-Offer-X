import type { Metadata } from "next";
import { ROLE_LABEL } from "@/components/layout/nav-config";
import { GenericStatusBadge } from "@/components/ui/badges";
import { Card, DataTable, DefinitionList, Notice, PageHeader, Td } from "@/components/ui/primitives";
import { ORG_ROLES, requirePageUser } from "@/server/auth/session";
import { getOrganizationProfile } from "@/server/services/organization.service";

export const metadata: Metadata = { title: "Organization" };

export default async function OrganizationPage() {
  const user = await requirePageUser(ORG_ROLES);
  if (!user.organizationId) return <Notice tone="warning">Your account is not linked to an organization.</Notice>;
  const org = await getOrganizationProfile(user.organizationId);

  return (
    <>
      <PageHeader title={org.name} description="Organization identity verification and team." />
      <div className="space-y-6">
        <Card title="Identity verification">
          <DefinitionList
            items={[
              { term: "Status", value: <GenericStatusBadge status={org.verificationStatus} /> },
              { term: "Registered e-mail domain", value: org.domain },
              { term: "Registration number", value: org.registrationNumber },
              { term: "Website", value: org.website ?? "—" },
              { term: "Reviewer note", value: org.reviewNote ?? "—" },
              { term: "Blacklisted", value: org.blacklisted ? "Yes" : "No" },
            ]}
          />
          <p className="mt-4 text-sm text-slate-700">
            HR identity is tied to this domain: only people with an <span className="font-mono">@{org.domain}</span> e-mail can join your
            organization on OfferTrust.
          </p>
        </Card>
        <DataTable caption="Team members" headers={["Name", "E-mail", "Role"]}>
          {org.members.map((m) => (
            <tr key={m.id}>
              <Td>{m.name}</Td>
              <Td>{m.email}</Td>
              <Td>{ROLE_LABEL[m.role]}</Td>
            </tr>
          ))}
        </DataTable>
      </div>
    </>
  );
}
