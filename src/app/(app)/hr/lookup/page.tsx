import type { Metadata } from "next";
import { Card, Notice, PageHeader } from "@/components/ui/primitives";
import { ORG_ROLES, requirePageUser } from "@/server/auth/session";
import { LookupForm } from "./lookup-form";

export const metadata: Metadata = { title: "Candidate offer check" };

export default async function LookupPage() {
  const user = await requirePageUser(ORG_ROLES);
  return (
    <>
      <PageHeader
        title="Does this candidate hold another offer?"
        description="See a candidate's other verified offers – only the details they chose to share with your organization, and only while their consent is active."
      />
      {user.organizationVerified ? (
        <Card>
          <LookupForm />
        </Card>
      ) : (
        <Notice tone="warning" title="Not available yet">
          Your organization must be verified before you can look up candidates.
        </Notice>
      )}
    </>
  );
}
