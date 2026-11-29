import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/server/db";
import { computeEntryHash, GENESIS_HASH, verifyChain, type ChainVerification } from "@/server/domain/audit-chain";

/** Arbitrary lock key that serializes appends so the hash chain never forks. */
const AUDIT_LOCK_KEY = 7_302_026;

export interface AuditEvent {
  actorId: string | null;
  action: string;
  entityType: "OFFER" | "ORGANIZATION" | "USER" | "CONSENT" | "FRAUD_REPORT" | "BLACKLIST" | "APPEAL";
  entityId: string;
  metadata?: Record<string, unknown>;
}

/** Appends an event to the hash-chained audit log. Must run inside the caller's transaction. */
export async function recordAudit(tx: Tx, event: AuditEvent): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
  const last = await tx.auditLog.findFirst({ orderBy: { id: "desc" }, select: { hash: true } });
  const prevHash = last?.hash ?? GENESIS_HASH;
  // Millisecond precision matches what Postgres stores, keeping the hash reproducible.
  const createdAt = new Date();
  const metadata = (event.metadata ?? {}) as Prisma.InputJsonObject;
  const hash = computeEntryHash(prevHash, { ...event, metadata, createdAt });
  await tx.auditLog.create({
    data: { ...event, metadata, prevHash, hash, createdAt },
  });
}

export async function getEntityAuditTrail(entityType: AuditEvent["entityType"], entityId: string) {
  return db.auditLog.findMany({
    where: { entityType, entityId },
    orderBy: { id: "asc" },
    select: { id: true, action: true, metadata: true, createdAt: true, hash: true, actor: { select: { name: true, role: true } } },
  });
}

export async function getRecentAuditEntries(limit = 50) {
  return db.auditLog.findMany({
    orderBy: { id: "desc" },
    take: limit,
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      createdAt: true,
      hash: true,
      actor: { select: { name: true, role: true } },
    },
  });
}

/** Re-computes the full chain in batches to bound memory. */
export async function verifyAuditChain(): Promise<ChainVerification> {
  const BATCH = 1000;
  let anchor = GENESIS_HASH;
  let cursor = 0;
  let checked = 0;
  for (;;) {
    const batch = await db.auditLog.findMany({ where: { id: { gt: cursor } }, orderBy: { id: "asc" }, take: BATCH });
    if (batch.length === 0) return { valid: true, checked };
    const result = verifyChain(batch, anchor);
    if (!result.valid) return { ...result, checked: checked + result.checked };
    checked += batch.length;
    anchor = batch[batch.length - 1].hash;
    cursor = batch[batch.length - 1].id;
  }
}
