import type { Metadata } from "next";
import { issueOfferAction } from "@/app/actions/offers";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { Card, Notice, PageHeader } from "@/components/ui/primitives";
import { ORG_ROLES, requirePageUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Issue an offer" };

export default async function IssueOfferPage() {
  const user = await requirePageUser(ORG_ROLES);
  return (
    <>
      <PageHeader
        title="Issue an official offer"
        description="Issued offers are verified immediately, digitally signed, given a unique offer ID and a QR-coded PDF the candidate can share."
      />
      {!user.organizationVerified || user.blacklisted ? (
        <Notice tone="warning" title="Not available yet">
          Only members of a verified, non-blacklisted organization can issue offers.
        </Notice>
      ) : (
        <Card>
          <ActionForm action={issueOfferAction}>
            <TextField name="candidateEmail" label="Candidate e-mail" type="email" required hint="The candidate must have an OfferTrust account." />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField name="roleTitle" label="Role" required />
              <TextField name="location" label="Location" />
              <TextField name="ctc" label="Total CTC (₹ per year)" inputMode="numeric" required />
              <TextField name="fixedPay" label="Fixed pay (₹ per year)" inputMode="numeric" required />
              <TextField name="variablePay" label="Variable pay (₹ per year)" inputMode="numeric" required hint="Enter 0 if there is none." />
              <TextField name="joiningDate" label="Joining date" type="date" />
              <TextField name="validUntil" label="Respond by (offer expiry)" type="date" />
            </div>
            <SubmitButton pendingText="Issuing…">Issue signed offer</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
