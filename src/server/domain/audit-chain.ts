import { createHash } from "node:crypto";

/**
 * Tamper-evident audit trail (blockchain-style hash chain, without a blockchain).
 * hash_n = SHA-256(hash_{n-1} || canonical(entry_n)). Editing or deleting any entry
 * invalidates every hash after it.
 */

export const GENESIS_HASH = "0".repeat(64);

export interface ChainEntryContent {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  createdAt: Date;
}

/** JSON with sorted keys, so hashing is independent of property order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export function computeEntryHash(prevHash: string, entry: ChainEntryContent): string {
  return createHash("sha256")
    .update(prevHash)
    .update(
      canonicalJson({
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata,
        createdAt: entry.createdAt.toISOString(),
      }),
    )
    .digest("hex");
}

export interface StoredChainEntry extends ChainEntryContent {
  id: number;
  prevHash: string;
  hash: string;
}

export type ChainVerification = { valid: true; checked: number } | { valid: false; checked: number; brokenAtId: number };

/**
 * Verifies entries ordered by id ascending. `anchorHash` is the hash of the entry preceding
 * the first one (genesis by default), which allows verifying a long chain in batches.
 */
export function verifyChain(entries: readonly StoredChainEntry[], anchorHash: string = GENESIS_HASH): ChainVerification {
  let expectedPrev = anchorHash;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.prevHash !== expectedPrev || computeEntryHash(entry.prevHash, entry) !== entry.hash) {
      return { valid: false, checked: i, brokenAtId: entry.id };
    }
    expectedPrev = entry.hash;
  }
  return { valid: true, checked: entries.length };
}
