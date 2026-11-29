import { describe, expect, it } from "vitest";
import { canonicalJson, computeEntryHash, GENESIS_HASH, verifyChain, type StoredChainEntry } from "@/server/domain/audit-chain";

function buildChain(count: number): StoredChainEntry[] {
  const entries: StoredChainEntry[] = [];
  let prevHash = GENESIS_HASH;
  for (let i = 1; i <= count; i++) {
    const content = { actorId: `user_${i}`, action: "OFFER_VERIFIED", entityType: "OFFER", entityId: `offer_${i}`, metadata: { n: i }, createdAt: new Date(2026, 10, 29, 10, i) };
    const hash = computeEntryHash(prevHash, content);
    entries.push({ ...content, id: i, prevHash, hash });
    prevHash = hash;
  }
  return entries;
}

describe("canonical JSON", () => {
  it("is independent of key order", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(canonicalJson({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  });
});

describe("hash-chained audit trail", () => {
  it("verifies an untouched chain", () => {
    expect(verifyChain(buildChain(5))).toEqual({ valid: true, checked: 5 });
  });

  it("detects an edited entry", () => {
    const chain = buildChain(5);
    chain[2] = { ...chain[2], metadata: { n: 999 } };
    expect(verifyChain(chain)).toEqual({ valid: false, checked: 2, brokenAtId: 3 });
  });

  it("detects a deleted entry", () => {
    const chain = buildChain(5);
    chain.splice(1, 1);
    expect(verifyChain(chain)).toMatchObject({ valid: false, brokenAtId: 3 });
  });

  it("can verify a later batch from an anchor hash", () => {
    const chain = buildChain(6);
    expect(verifyChain(chain.slice(3), chain[2].hash)).toEqual({ valid: true, checked: 3 });
    expect(verifyChain(chain.slice(3))).toMatchObject({ valid: false });
  });
});
