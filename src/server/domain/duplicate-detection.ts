import { createHash } from "node:crypto";

/**
 * Duplicate offer detection uses three independent signals:
 *  1. Exact file hash   – the same document uploaded twice.
 *  2. Content fingerprint – same candidate + company + role + CTC + joining month,
 *     even if the file was re-scanned or edited cosmetically.
 *  3. Text similarity   – near-identical letter text (template reuse / tampering).
 */

export interface FingerprintInput {
  candidateId: string;
  companyName: string;
  roleTitle: string;
  ctc: number;
  joiningDate?: Date | null;
}

/** Lower-cases, strips punctuation and common company suffixes so "ACME Pvt. Ltd." == "acme". */
export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(private|pvt|limited|ltd|inc|llp|llc|corp|corporation|co|technologies|technology|tech)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function offerFingerprint(input: FingerprintInput): string {
  const joiningMonth = input.joiningDate ? input.joiningDate.toISOString().slice(0, 7) : "none";
  const canonical = [
    input.candidateId,
    normalizeCompanyName(input.companyName),
    normalizeText(input.roleTitle),
    Math.round(input.ctc),
    joiningMonth,
  ].join("|");
  return sha256Hex(canonical);
}

function shingles(text: string, size = 3): Set<string> {
  const words = normalizeText(text).split(" ").filter(Boolean);
  const result = new Set<string>();
  if (words.length < size) {
    if (words.length) result.add(words.join(" "));
    return result;
  }
  for (let i = 0; i <= words.length - size; i++) {
    result.add(words.slice(i, i + size).join(" "));
  }
  return result;
}

/** Jaccard similarity of word 3-shingles, in [0, 1]. */
export function textSimilarity(a: string, b: string): number {
  const sa = shingles(a);
  const sb = shingles(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let intersection = 0;
  const [small, large] = sa.size < sb.size ? [sa, sb] : [sb, sa];
  for (const s of small) if (large.has(s)) intersection++;
  return intersection / (sa.size + sb.size - intersection);
}

export const NEAR_DUPLICATE_THRESHOLD = 0.85;

export type DuplicateMatch =
  | { kind: "FILE_HASH"; offerId: string }
  | { kind: "FINGERPRINT"; offerId: string }
  | { kind: "TEXT_SIMILARITY"; offerId: string; similarity: number };

/** Picks the most similar candidate letter above the threshold, if any. */
export function findNearDuplicate(
  text: string,
  candidates: { offerId: string; text: string }[],
  threshold = NEAR_DUPLICATE_THRESHOLD,
): DuplicateMatch | null {
  let best: DuplicateMatch | null = null;
  for (const candidate of candidates) {
    const similarity = textSimilarity(text, candidate.text);
    if (similarity >= threshold && (!best || (best.kind === "TEXT_SIMILARITY" && similarity > best.similarity))) {
      best = { kind: "TEXT_SIMILARITY", offerId: candidate.offerId, similarity };
    }
  }
  return best;
}
