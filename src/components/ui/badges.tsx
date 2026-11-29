import type { OfferStatus, VerificationStatus } from "@/generated/prisma/enums";
import { humanize } from "@/lib/format";

/**
 * Status is always conveyed by text + icon, never by colour alone (WCAG 1.4.1).
 * Icons are decorative (aria-hidden) because the text carries the meaning.
 */

type Tone = "green" | "amber" | "red" | "slate" | "blue";

const toneClass: Record<Tone, string> = {
  green: "bg-green-100 text-green-900 ring-green-300",
  amber: "bg-amber-100 text-amber-950 ring-amber-300",
  red: "bg-red-100 text-red-900 ring-red-300",
  slate: "bg-slate-100 text-slate-800 ring-slate-300",
  blue: "bg-brand-50 text-brand-800 ring-brand-100",
};

export function Badge({ tone, icon, children, label }: { tone: Tone; icon: string; children: string; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${toneClass[tone]}`}>
      <span aria-hidden="true">{icon}</span>
      {label && <span className="sr-only">{label}: </span>}
      {children}
    </span>
  );
}

const verificationTone: Record<VerificationStatus, [Tone, string]> = {
  VERIFIED: ["green", "✔"],
  PENDING_VERIFICATION: ["amber", "⏳"],
  REJECTED: ["red", "✖"],
  EXPIRED: ["slate", "⌛"],
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const [tone, icon] = verificationTone[status];
  return (
    <Badge tone={tone} icon={icon} label="Verification">
      {humanize(status)}
    </Badge>
  );
}

const lifecycleTone: Record<OfferStatus, [Tone, string]> = {
  OFFERED: ["blue", "✉"],
  ACCEPTED: ["green", "✓"],
  DECLINED: ["slate", "↩"],
  WITHDRAWN: ["red", "⊘"],
  JOINED: ["green", "★"],
};

export function LifecycleBadge({ status }: { status: OfferStatus }) {
  const [tone, icon] = lifecycleTone[status];
  return (
    <Badge tone={tone} icon={icon} label="Offer status">
      {humanize(status)}
    </Badge>
  );
}

export function RiskBadge({ score }: { score: number | null }) {
  if (score === null) return <Badge tone="slate" icon="?" label="Fraud risk">Not assessed</Badge>;
  const [tone, icon, text]: [Tone, string, string] =
    score >= 60 ? ["red", "⚠", "High"] : score >= 30 ? ["amber", "!", "Medium"] : ["green", "✓", "Low"];
  return (
    <Badge tone={tone} icon={icon} label="Fraud risk">
      {`${text} (${score}/100)`}
    </Badge>
  );
}

export function GenericStatusBadge({ status }: { status: string }) {
  const tone: Tone =
    status === "UPHELD" || status === "DENIED" || status === "REJECTED"
      ? "red"
      : status === "OPEN" || status === "PENDING" || status === "UNDER_REVIEW"
        ? "amber"
        : status === "VERIFIED" || status === "GRANTED"
          ? "green"
          : "slate";
  return (
    <Badge tone={tone} icon="•">
      {humanize(status)}
    </Badge>
  );
}
