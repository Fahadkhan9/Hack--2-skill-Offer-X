import type { Metadata } from "next";
import Link from "next/link";
import { GenericStatusBadge } from "@/components/ui/badges";
import { DataTable, EmptyState, PageHeader, Td } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listBlacklist } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Blacklist register" };

export default async function BlacklistPage() {
  await requirePageUser(["ADMIN"]);
  const entries = await listBlacklist();
  return (
    <>
      <PageHeader
        title="Blacklist register"
        description="Every entry links to the upheld investigation it is based on. Lifted entries stay on record."
      />
      {entries.length === 0 ? (
        <EmptyState>Nobody is blacklisted.</EmptyState>
      ) : (
        <DataTable caption="Blacklist entries" hideCaption headers={["Subject", "Type", "Reason", "Since", "State", "Appeals", "Evidence"]}>
          {entries.map((e) => (
            <tr key={e.id}>
              <Td>{e.subjectOrg ? `${e.subjectOrg.name} (${e.subjectOrg.domain})` : `${e.subjectUser?.name} (${e.subjectUser?.email})`}</Td>
              <Td>{e.subjectType === "ORGANIZATION" ? "Organization" : "User"}</Td>
              <Td>{e.reason}</Td>
              <Td>{formatDate(e.createdAt)}</Td>
              <Td>
                <GenericStatusBadge status={e.active ? "ACTIVE" : "LIFTED"} />
              </Td>
              <Td>{e.appeals.length}</Td>
              <Td>
                <Link className="text-brand-700 underline" href={`/admin/reports/${e.reportId}`}>
                  Investigation
                </Link>
              </Td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
