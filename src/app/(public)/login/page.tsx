import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton, TextField } from "@/components/ui/form";
import { Card, PageHeader } from "@/components/ui/primitives";
import { dashboardPathFor, getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathFor(user.role));
  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Sign in" description="Access your OfferTrust dashboard." />
      <Card>
        <ActionForm action={loginAction}>
          <TextField name="email" label="E-mail" type="email" autoComplete="email" required />
          <TextField name="password" label="Password" type="password" autoComplete="current-password" required />
          <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
        </ActionForm>
        <p className="mt-4 text-sm text-slate-700">
          New here?{" "}
          <Link href="/register" className="font-semibold text-brand-700 underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
