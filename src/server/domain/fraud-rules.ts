/**
 * Deterministic fraud heuristics. These run on every offer regardless of AI availability,
 * and their flags are combined with the AI assessment into a single risk score.
 * The score is advisory: it never approves or rejects an offer on its own.
 */

export type RiskSeverity = "LOW" | "MEDIUM" | "HIGH";

export interface RiskFlag {
  code: string;
  severity: RiskSeverity;
  message: string;
}

export interface OfferFacts {
  companyName: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningDate?: Date | null;
  /** Domain of the e-mail / website printed on the letter, if known. */
  contactDomain?: string | null;
  /** Whether the company is a verified organization on OfferTrust. */
  companyVerifiedOnPlatform: boolean;
  /** Registered domain of the matching organization, if any. */
  registeredDomain?: string | null;
  letterText?: string | null;
}

export const FREE_MAIL_DOMAINS: ReadonlySet<string> = new Set([
  "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com", "proton.me", "protonmail.com", "aol.com", "icloud.com",
]);

const SCAM_PHRASES = [
  "registration fee", "security deposit", "refundable deposit", "processing fee", "training fee",
  "pay the amount", "transfer the amount", "upi", "within 24 hours", "kit charges", "laptop deposit",
];

/** Tolerance for rounding in CTC breakdowns (₹1,000). */
const CTC_TOLERANCE = 1000;
/** Annual CTCs above this are flagged for manual review (₹2 crore). */
const IMPLAUSIBLE_CTC = 20_000_000;
const SEVERITY_WEIGHT: Record<RiskSeverity, number> = { LOW: 10, MEDIUM: 25, HIGH: 45 };

export function evaluateFraudRules(facts: OfferFacts, now: Date = new Date()): RiskFlag[] {
  const flags: RiskFlag[] = [];

  if (Math.abs(facts.fixedPay + facts.variablePay - facts.ctc) > CTC_TOLERANCE) {
    flags.push({
      code: "CTC_MISMATCH",
      severity: "HIGH",
      message: "Fixed + variable pay does not add up to the stated CTC.",
    });
  }
  if (facts.variablePay > facts.fixedPay) {
    flags.push({ code: "VARIABLE_EXCEEDS_FIXED", severity: "MEDIUM", message: "Variable pay is larger than fixed pay." });
  }
  if (facts.ctc <= 0 || facts.ctc > IMPLAUSIBLE_CTC) {
    flags.push({ code: "IMPLAUSIBLE_CTC", severity: "MEDIUM", message: "CTC is outside the plausible range." });
  }
  if (!facts.companyVerifiedOnPlatform) {
    flags.push({
      code: "UNVERIFIED_COMPANY",
      severity: "MEDIUM",
      message: "The issuing company is not a verified organization on OfferTrust.",
    });
  }
  const contact = facts.contactDomain?.toLowerCase().trim();
  if (contact && FREE_MAIL_DOMAINS.has(contact)) {
    flags.push({ code: "FREE_MAIL_DOMAIN", severity: "HIGH", message: `Letter uses a free e-mail domain (${contact}).` });
  } else if (contact && facts.registeredDomain && !contact.endsWith(facts.registeredDomain.toLowerCase())) {
    flags.push({
      code: "DOMAIN_MISMATCH",
      severity: "HIGH",
      message: `Letter domain (${contact}) does not match the company's registered domain (${facts.registeredDomain}).`,
    });
  }
  if (facts.joiningDate && facts.joiningDate.getTime() < now.getTime() - 365 * 24 * 3600 * 1000) {
    flags.push({ code: "STALE_JOINING_DATE", severity: "LOW", message: "Joining date is more than a year in the past." });
  }
  const text = facts.letterText?.toLowerCase() ?? "";
  const phrases = SCAM_PHRASES.filter((phrase) => text.includes(phrase));
  if (phrases.length > 0) {
    flags.push({
      code: "PAYMENT_REQUEST_LANGUAGE",
      severity: "HIGH",
      message: `Letter contains payment-request language: ${phrases.join(", ")}.`,
    });
  }
  return flags;
}

/** Combines rule flags with an optional AI score (0-100) into a 0-100 risk score. */
export function combineRiskScore(flags: readonly RiskFlag[], aiScore?: number | null): number {
  const ruleScore = Math.min(100, flags.reduce((sum, f) => sum + SEVERITY_WEIGHT[f.severity], 0));
  if (aiScore === undefined || aiScore === null) return ruleScore;
  const clampedAi = Math.max(0, Math.min(100, Math.round(aiScore)));
  // Take the stronger signal, nudged by the other, so neither source can mask the other.
  return Math.min(100, Math.round(Math.max(ruleScore, clampedAi) * 0.8 + Math.min(ruleScore, clampedAi) * 0.2));
}

export function riskLevel(score: number): RiskSeverity {
  if (score >= 60) return "HIGH";
  if (score >= 30) return "MEDIUM";
  return "LOW";
}

export interface ClaimedTerms {
  companyName: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
}

export interface ExtractedTerms {
  companyName: string | null;
  ctc: number | null;
  fixedPay: number | null;
  variablePay: number | null;
}

/** Relative tolerance between what the candidate typed and what the letter says (2%). */
const CLAIM_TOLERANCE = 0.02;

function differs(claimed: number, extracted: number | null): boolean {
  if (extracted === null || extracted === 0) return false;
  return Math.abs(claimed - extracted) / extracted > CLAIM_TOLERANCE;
}

/**
 * Detects incorrect salary claims: compares the figures a candidate entered with the
 * figures the AI read from the uploaded letter itself.
 */
export function compareClaimWithDocument(
  claimed: ClaimedTerms,
  extracted: ExtractedTerms,
  normalizeCompany: (name: string) => string,
): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const mismatched = (["ctc", "fixedPay", "variablePay"] as const).filter((key) => differs(claimed[key], extracted[key]));
  if (mismatched.length > 0) {
    flags.push({
      code: "CLAIM_MISMATCH",
      severity: "HIGH",
      message: `Entered compensation differs from the letter (${mismatched.join(", ")}).`,
    });
  }
  if (extracted.companyName && normalizeCompany(extracted.companyName) !== normalizeCompany(claimed.companyName)) {
    flags.push({
      code: "COMPANY_MISMATCH",
      severity: "HIGH",
      message: `Letter names "${extracted.companyName}", but the offer was submitted for "${claimed.companyName}".`,
    });
  }
  return flags;
}
