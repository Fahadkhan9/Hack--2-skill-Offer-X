"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { lookupCandidateAction, requestConsentAction } from "@/app/actions/consent";
import { LifecycleBadge, VerificationBadge } from "@/components/ui/badges";
import { ActionForm, FormMessage, SubmitButton } from "@/components/ui/form";
import { DataTable, Notice, Td } from "@/components/ui/primitives";
import { formatDate, formatInr } from "@/lib/format";

const hidden = <span className="text-slate-500">Not shared</span>;

export function LookupForm() {
  const [state, action] = useActionState(lookupCandidateAction, null);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
  const result = state?.result;

  return (
    <div className="space-y-6">
      <form action={action} onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end" noValidate>
        <div className="flex-1">
          <label htmlFor="candidate-email" className="block text-sm font-medium text-slate-800">
            Candidate e-mail
          </label>
          <input
            id="candidate-email"
            name="candidateEmail"
            type="email"
            required
            defaultValue={state?.email}
            className="mt-1 block w-full rounded-md border border-slate-400 bg-white px-3 py-2"
          />
        </div>
        <SubmitButton pendingText="Checking…">Check offers</SubmitButton>
      </form>

      <FormMessage state={state?.ok ? null : state} />

      <div aria-live="polite">
        {result && !result.found && (
          <div className="space-y-3">
            <Notice title="No shared offer information">
              Either this person has no OfferTrust account, or they have not shared their offers with your organization. Only the
              candidate can grant access.
            </Notice>
            <ActionForm action={requestConsentAction} className="flex items-end gap-2">
              <input type="hidden" name="candidateEmail" value={state?.email ?? ""} />
              <SubmitButton variant="secondary" pendingText="Sending…">
                Ask the candidate to share
              </SubmitButton>
            </ActionForm>
          </div>
        )}

        {result?.found && (
          <div className="space-y-3">
            {result.candidate.blacklisted && (
              <Notice tone="danger" title="Blacklisted candidate">
                This candidate was blacklisted after a verified fraud investigation.
              </Notice>
            )}
            <p className="text-slate-800">
              <span className="font-semibold">{result.candidate.name}</span> shares {result.offers.length} verified offer(s) with you
              {result.expiresAt ? ` until ${formatDate(result.expiresAt)}` : ""}. Fields they did not share are hidden. This lookup was
              recorded and is visible to the candidate.
            </p>
            {result.offers.length > 0 && (
              <DataTable caption="Candidate's other verified offers (shared with consent)" headers={["Offer ID", "Company & role", "Status", "CTC", "Fixed", "Variable", "Verification"]}>
                {result.offers.map((o) => (
                  <tr key={o.publicId}>
                    <Td className="font-mono">{o.publicId}</Td>
                    <Td>{o.companyName ? `${o.companyName} – ${o.roleTitle}` : hidden}</Td>
                    <Td>{o.status ? <LifecycleBadge status={o.status} /> : hidden}</Td>
                    <Td>{o.ctc !== undefined ? formatInr(o.ctc) : hidden}</Td>
                    <Td>{o.fixedPay !== undefined ? formatInr(o.fixedPay) : hidden}</Td>
                    <Td>{o.variablePay !== undefined ? formatInr(o.variablePay) : hidden}</Td>
                    <Td>
                      <VerificationBadge status={o.verificationStatus} />
                    </Td>
                  </tr>
                ))}
              </DataTable>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
