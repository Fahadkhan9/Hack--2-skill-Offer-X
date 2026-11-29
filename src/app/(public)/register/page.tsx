import type { Metadata } from "next";
import Link from "next/link";
import { registerCandidateAction, registerOrganizationAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { Card, PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Create account" };

const PASSWORD_HINT = "At least 10 characters, including a letter and a number.";

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { type } = await searchParams;
  const isOrganization = type === "organization";
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Create your OfferTrust account" />
      <nav aria-label="Account type" className="mb-4">
        <ul className="flex gap-2">
          <li>
            <Link
              href="/register"
              aria-current={!isOrganization ? "page" : undefined}
              className={`inline-block rounded-md px-4 py-2 text-sm font-semibold ${!isOrganization ? "bg-brand-700 text-white" : "border border-slate-400 bg-white"}`}
            >
              I am a candidate / student
            </Link>
          </li>
          <li>
            <Link
              href="/register?type=organization"
              aria-current={isOrganization ? "page" : undefined}
              className={`inline-block rounded-md px-4 py-2 text-sm font-semibold ${isOrganization ? "bg-brand-700 text-white" : "border border-slate-400 bg-white"}`}
            >
              I am HR / a company
            </Link>
          </li>
        </ul>
      </nav>
      <Card>
        {isOrganization ? (
          <ActionForm action={registerOrganizationAction}>
            <p className="text-sm text-slate-700">
              Use your official company e-mail. If your company is already on OfferTrust you will join it as HR; otherwise you will
              register the organization, which an administrator verifies before you can issue or verify offers.
            </p>
            <TextField name="name" label="Full name" autoComplete="name" required />
            <TextField name="email" label="Official company e-mail" type="email" autoComplete="email" required hint="Personal e-mail providers (Gmail, Yahoo…) are not accepted." />
            <TextField name="password" label="Password" type="password" autoComplete="new-password" required hint={PASSWORD_HINT} />
            <fieldset className="space-y-4 rounded-md border border-slate-200 p-4">
              <legend className="px-1 text-sm font-semibold">New organization details (only if your company is not registered yet)</legend>
              <TextField name="companyName" label="Registered company name" autoComplete="organization" />
              <TextField name="registrationNumber" label="Company registration number (CIN / LLPIN)" />
              <TextField name="website" label="Company website" type="url" placeholder="https://" />
            </fieldset>
            <SubmitButton pendingText="Creating account…">Create organization account</SubmitButton>
          </ActionForm>
        ) : (
          <ActionForm action={registerCandidateAction}>
            <TextField name="name" label="Full name" autoComplete="name" required />
            <TextField name="email" label="E-mail" type="email" autoComplete="email" required />
            <TextField name="college" label="College / university" required />
            <TextField name="password" label="Password" type="password" autoComplete="new-password" required hint={PASSWORD_HINT} />
            <SubmitButton pendingText="Creating account…">Create candidate account</SubmitButton>
          </ActionForm>
        )}
        <p className="mt-4 text-sm text-slate-700">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-brand-700 underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
