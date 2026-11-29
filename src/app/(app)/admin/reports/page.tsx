import type { Metadata } from "next";
import Link from "next/link";
import { GenericStatusBadge } from "@/components/ui/badges";
import { DataTable, EmptyState, PageHeader, Td } from "@/components/ui/primitives";
import { formatDate, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listReports } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Fraud investigations" };

export default async function AdminReportsPage() {
  await requirePageUser(["ADMIN"]);
  const reports = await listReports();
  return (
    <>
      <PageHeader
        title="Fraud investigations"
        description="Every report moves through Open → Under review → Upheld or Dismissed. Blacklisting is only possible on an upheld report, with a recorded reason."
      />
      {reports.length === 0 ? (
        <EmptyState>No fraud reports.</EmptyState>
      ) : (
        <DataTable caption="All fraud reports" hideCaption headers={["Filed", "Subject", "Offer", "Category", "Status", ""]}>
          {reports.map((r) => (
            <tr key={r.id}>
              <Td>{formatDate(r.createdAt)}</Td>
              <Td>{r.subjectType === "ORGANIZATION" ? r.subjectOrg?.name : r.subjectUser?.name}</Td>
              <Td className="font-mono">{r.offer?.publicId ?? "—"}</Td>
              <Td>{humanize(r.category)}</Td>
              <Td>
                <GenericStatusBadge status={r.status} />
              </Td>
              <Td>
                <Link href={`/admin/reports/${r.id}`} className="font-semibold text-brand-700 underline">
                  Open<span className="sr-only"> report filed {formatDate(r.createdAt)}</span>
                </Link>
              </Td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
