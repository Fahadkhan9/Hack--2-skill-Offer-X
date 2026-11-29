import { z } from "zod";

/**
 * Contract between OfferTrust and any document-analysis provider (Gemini today).
 * Keeping it provider-agnostic lets tests inject a fake analyzer and lets the app
 * degrade to rule-based checks when the AI is unavailable.
 */

const optionalString = z
  .string()
  .nullish()
  .transform((v) => (v && v.trim() ? v.trim() : null));
const optionalAmount = z.number().nonnegative().nullish().transform((v) => (v === undefined ? null : v));
const optionalDate = optionalString.transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null));

export const offerAnalysisSchema = z.object({
  isOfferLetter: z.boolean(),
  companyName: optionalString,
  roleTitle: optionalString,
  candidateName: optionalString,
  location: optionalString,
  ctc: optionalAmount,
  fixedPay: optionalAmount,
  variablePay: optionalAmount,
  joiningDate: optionalDate,
  validUntil: optionalDate,
  contactEmailDomain: optionalString,
  letterText: z.string().max(20_000).default(""),
  fraudRiskScore: z.number().min(0).max(100),
  fraudSignals: z.array(z.string().max(300)).max(10).default([]),
  summary: z.string().max(600).default(""),
});

export type OfferAnalysis = z.infer<typeof offerAnalysisSchema>;

export interface OfferAnalyzer {
  /** Returns null when analysis is unavailable (no key, timeout, provider error). Never throws. */
  analyze(file: Uint8Array, mimeType: string): Promise<OfferAnalysis | null>;
}

/** Parses untrusted model output; anything off-schema is discarded rather than trusted. */
export function parseOfferAnalysis(raw: string | undefined | null): OfferAnalysis | null {
  if (!raw) return null;
  try {
    const result = offerAnalysisSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export const nullAnalyzer: OfferAnalyzer = { analyze: async () => null };
