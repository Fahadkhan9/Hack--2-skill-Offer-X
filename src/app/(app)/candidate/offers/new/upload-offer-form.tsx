"use client";

import { useRef, useState, useTransition, type ChangeEvent } from "react";
import { extractOfferAction, submitOfferAction, type ExtractState } from "@/app/actions/offers";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { Notice } from "@/components/ui/primitives";

const MAX_BYTES = 4 * 1024 * 1024;

type Analysis = NonNullable<NonNullable<ExtractState>["analysis"]>;
const PREFILL_FIELDS = ["companyName", "roleTitle", "ctc", "fixedPay", "variablePay", "location", "joiningDate", "validUntil"] as const;

/** Fills only the fields the candidate has not typed into, so AI never overwrites their input. */
function prefillEmptyFields(form: HTMLFormElement, analysis: Analysis) {
  for (const name of PREFILL_FIELDS) {
    const input = form.elements.namedItem(name);
    const value = analysis[name];
    if (input instanceof HTMLInputElement && !input.value && value !== null && value !== undefined) input.value = String(value);
  }
}

/**
 * Upload flow: choosing a file triggers AI/OCR extraction to pre-fill the form; the candidate
 * reviews every value before submitting. On submit, the server re-analyzes the file and flags
 * any difference between what was entered and what the letter actually says.
 */
export function UploadOfferForm({ companies }: { companies: string[] }) {
  const [extraction, setExtraction] = useState<ExtractState>(null);
  const [isExtracting, startExtracting] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setExtraction(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setExtraction({ ok: false, message: "The file is larger than 4 MB." });
      return;
    }
    const formData = new FormData();
    formData.set("file", file);
    startExtracting(async () => {
      const result = await extractOfferAction(null, formData);
      if (result?.analysis && formRef.current) prefillEmptyFields(formRef.current, result.analysis);
      setExtraction(result);
    });
  }

  return (
    <ActionForm action={submitOfferAction} encType="multipart/form-data" ref={formRef}>
      <TextField
        name="file"
        label="Offer letter"
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        required
        hint="PDF, PNG or JPEG, up to 4 MB. Stored encrypted; only you, the issuing company and administrators can open it."
        onChange={onFileChange}
      />

      <div aria-live="polite">
        {isExtracting && <Notice>Reading your letter with AI (OCR)… fields you leave empty will be filled in.</Notice>}
        {!isExtracting && extraction?.message && (
          <Notice tone={extraction.ok ? "success" : "warning"}>{extraction.message}</Notice>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="companyName" label="Company" required list="company-list" hint="Pick a verified company from the list where possible." />
        <datalist id="company-list">
          {companies.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <TextField name="roleTitle" label="Role" required />
        <TextField name="ctc" label="Total CTC (₹ per year)" inputMode="numeric" required />
        <TextField name="fixedPay" label="Fixed pay (₹ per year)" inputMode="numeric" required />
        <TextField name="variablePay" label="Variable pay (₹ per year)" inputMode="numeric" required hint="Enter 0 if there is none." />
        <TextField name="location" label="Location" />
        <TextField name="joiningDate" label="Joining date" type="date" />
        <TextField name="validUntil" label="Respond by (offer expiry)" type="date" />
      </div>

      <p className="text-sm text-slate-700">
        By submitting, you confirm the details match your letter. Mismatches between the figures entered and the letter are flagged to
        the verifying company.
      </p>
      <SubmitButton pendingText="Uploading and analyzing…">Submit for verification</SubmitButton>
    </ActionForm>
  );
}
