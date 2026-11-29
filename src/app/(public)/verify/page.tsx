import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/primitives";
import { VerifyLookupForm } from "@/components/verify-lookup-form";

export const metadata: Metadata = { title: "Verify an offer" };

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const { id } = await searchParams;
  if (typeof id === "string" && id.trim()) redirect(`/verify/${encodeURIComponent(id.trim().toUpperCase())}`);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Verify an offer letter"
        description="Check whether an offer ID is genuine, who issued it and its verification status. Compensation and personal details are never shown publicly."
      />
      <Card>
        <VerifyLookupForm />
      </Card>
    </div>
  );
}
