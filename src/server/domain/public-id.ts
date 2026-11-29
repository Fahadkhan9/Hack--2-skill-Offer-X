import { randomInt } from "node:crypto";

/** Crockford-style alphabet without ambiguous characters (no I, L, O, U, 0, 1). */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const ID_LENGTH = 8;
export const PUBLIC_ID_PATTERN = /^OT-\d{4}-[2-9A-HJKMNP-TV-Z]{8}$/;

/** Human-friendly, non-sequential, unguessable offer ID, e.g. OT-2026-7K3F9QWX. */
export function generatePublicOfferId(now: Date = new Date()): string {
  let suffix = "";
  for (let i = 0; i < ID_LENGTH; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `OT-${now.getUTCFullYear()}-${suffix}`;
}

export function isValidPublicOfferId(value: string): boolean {
  return PUBLIC_ID_PATTERN.test(value);
}
