import type { Metadata } from "next";
import { fileReportAction } from "@/app/actions/fraud";
import { ActionForm, SelectField, SubmitButton, TextAreaField, TextField } from "@/components/ui/form";
import { Card, PageHeader } from "@/components/ui/primitives";
import { humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listVerifiedOrganizations } from "@/server/services/organization.service";

export const metadata: Metadata = { title: "Report fraud" };

const CATEGORIES = ["FAKE_OFFER", "MISLEADING_COMPENSATION", "IDENTITY_MISUSE", "DUPLICATE_OFFER", "OTHER"];

export default async function NewReportPage({ searchParams }: PageProps<"/reports/new">) {
  await requirePageUser();
  const [orgs, query] = await Promise.all([listVerifiedOrganizations(), searchParams]);
  const offerId = typeof query.offer === "string" ? query.offer : "";

  return (
    <>
      <PageHeader
        title="Report a fake or misleading offer"
        description="Describe what is wrong and provide evidence. Reports are confidential; the reported party is only informed if the report is upheld."
      />
      <Card>
        <ActionForm action={fileReportAction}>
          <SelectField
            name="target"
            label="What are you reporting?"
            required
            defaultValue={offerId ? "OFFER" : ""}
            placeholder="Choose…"
            options={[
              { value: "OFFER", label: "A specific offer (by offer ID)" },
              { value: "ORGANIZATION", label: "An organization / recruiter" },
            ]}
          />
          <TextField name="offerPublicId" label="Offer ID" defaultValue={offerId} placeholder="OT-2026-XXXXXXXX" hint="Required when reporting an offer." className="mt-1 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-mono uppercase" />
          <SelectField
            name="organizationId"
            label="Organization"
            placeholder="Choose (when reporting an organization)"
            options={orgs.map((o) => ({ value: o.id, label: o.name }))}
          />
          <SelectField name="category" label="Category" required options={CATEGORIES.map((c) => ({ value: c, label: humanize(c) }))} />
          <TextAreaField name="description" label="What happened?" required hint="At least 20 characters." />
          <TextAreaField name="evidence" label="Evidence" required hint="E.g. e-mails, payment requests, mismatching details, links. At least 10 characters." />
          <SubmitButton pendingText="Submitting…">Submit report</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
