import type { Metadata } from "next";
import { DataTable, Notice, PageHeader, Td } from "@/components/ui/primitives";
import { formatDateTime, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { getRecentAuditEntries, verifyAuditChain } from "@/server/services/audit.service";

export const metadata: Metadata = { title: "Audit trail" };

export default async function AuditPage() {
  await requirePageUser(["ADMIN"]);
  const [entries, chain] = await Promise.all([getRecentAuditEntries(100), verifyAuditChain()]);
  return (
    <>
      <PageHeader
        title="Audit trail"
        description="Append-only, hash-chained record of every security-relevant action. Each entry's hash covers the previous one, so edits or deletions are detectable."
      />
      <div className="mb-6">
        {chain.valid ? (
          <Notice tone="success" title="Chain verified">
            {chain.checked} entries re-hashed – the chain is intact.
          </Notice>
        ) : (
          <Notice tone="danger" title="Chain broken">
            Tampering detected at entry #{chain.brokenAtId}.
          </Notice>
        )}
      </div>
      <DataTable caption="Most recent 100 audit entries" headers={["#", "When", "Actor", "Action", "Entity", "Hash"]}>
        {entries.map((e) => (
          <tr key={e.id}>
            <Td>{e.id}</Td>
            <Td className="whitespace-nowrap">{formatDateTime(e.createdAt)}</Td>
            <Td>{e.actor ? `${e.actor.name} (${humanize(e.actor.role)})` : "System"}</Td>
            <Td>{humanize(e.action)}</Td>
            <Td className="text-xs">
              {humanize(e.entityType)} <span className="font-mono">{e.entityId.slice(0, 10)}…</span>
            </Td>
            <Td className="font-mono text-xs">{e.hash.slice(0, 16)}…</Td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}
