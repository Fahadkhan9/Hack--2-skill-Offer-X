import bcrypt from "bcryptjs";

const COST = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

let dummyHash: Promise<string> | null = null;

/**
 * Compares against a throwaway hash when the e-mail is unknown, so response time
 * does not reveal whether an account exists (user-enumeration defence).
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= bcrypt.hash("offertrust-timing-equalizer", COST);
  await bcrypt.compare(password, await dummyHash);
  return false;
}
