import type { Metadata } from "next";
import { GenericStatusBadge } from "@/components/ui/badges";
import { DataTable, EmptyState, LinkButton, Notice, PageHeader, Td } from "@/components/ui/primitives";
import { formatDate, humanize } from "@/lib/format";
import { requirePageUser } from "@/server/auth/session";
import { listReportsByReporter } from "@/server/services/fraud.service";

export const metadata: Metadata = { title: "Fraud reports" };

export default async function MyReportsPage({ searchParams }: PageProps<"/reports">) {
  const user = await requirePageUser();
  const [reports, query] = await Promise.all([listReportsByReporter(user.id), searchParams]);
  return (
    <>
      <PageHeader
        title="Fraud reports"
        description="Report fake or misleading offers and organizations. Every report is investigated by an administrator before any blacklisting, and the decision and its reason are recorded."
        actions={<LinkButton href="/reports/new">Report fraud</LinkButton>}
      />
      {query.filed && (
        <div className="mb-4">
          <Notice tone="success">Report filed. You will be notified as the investigation progresses.</Notice>
        </div>
      )}
      {reports.length === 0 ? (
        <EmptyState>You have not filed any reports.</EmptyState>
      ) : (
        <DataTable caption="Reports you filed" headers={["Filed", "About", "Category", "Status", "Decision"]}>
          {reports.map((r) => (
            <tr key={r.id}>
              <Td>{formatDate(r.createdAt)}</Td>
              <Td>{r.offer ? <span className="font-mono">{r.offer.publicId}</span> : r.subjectOrg?.name}</Td>
              <Td>{humanize(r.category)}</Td>
              <Td>
                <GenericStatusBadge status={r.status} />
              </Td>
              <Td>{r.decisionReason ?? "—"}</Td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
