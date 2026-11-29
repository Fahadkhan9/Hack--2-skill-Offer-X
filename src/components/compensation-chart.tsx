import type { CompensationGroup } from "@/server/domain/analytics";
import { formatLpa } from "@/lib/format";

/**
 * Server-rendered range chart (no client JS): each bar spans the 25th–75th percentile and the
 * marker shows the median. The data is also available in the accessible table below the chart,
 * so the SVG is presented as a single labelled image.
 */
export function CompensationChart({ groups }: { groups: CompensationGroup[] }) {
  const rows = groups.slice(0, 12);
  const max = Math.max(...rows.map((g) => g.p75Ctc)) * 1.1;
  const rowHeight = 36;
  const labelWidth = 220;
  const chartWidth = 480;
  const height = rows.length * rowHeight + 24;
  const x = (value: number) => labelWidth + (value / max) * chartWidth;
  const summary = rows.map((g) => `${g.companyName} ${g.roleTitle}: median ${formatLpa(g.medianCtc)}`).join("; ");

  return (
    <figure>
      <svg viewBox={`0 0 ${labelWidth + chartWidth + 70} ${height}`} className="h-auto w-full" role="img" aria-label={`Compensation ranges. ${summary}`}>
        {rows.map((g, i) => {
          const y = i * rowHeight + 12;
          return (
            <g key={`${g.companyName}-${g.roleTitle}`}>
              <text x={0} y={y + 14} className="fill-slate-800 text-[12px]">
                {`${g.companyName} · ${g.roleTitle}`.slice(0, 34)}
              </text>
              <rect x={x(g.p25Ctc)} y={y + 2} width={Math.max(4, x(g.p75Ctc) - x(g.p25Ctc))} height={18} rx={4} className="fill-brand-100 stroke-brand-600" />
              <line x1={x(g.medianCtc)} x2={x(g.medianCtc)} y1={y} y2={y + 22} className="stroke-brand-800" strokeWidth={3} />
              <text x={x(g.p75Ctc) + 6} y={y + 15} className="fill-slate-700 text-[11px]">
                {formatLpa(g.medianCtc)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 text-sm text-slate-600">
        Bar = middle 50% of verified CTCs (25th–75th percentile); dark line = median.
      </figcaption>
    </figure>
  );
}
