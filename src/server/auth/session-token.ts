import { jwtVerify, SignJWT } from "jose";
import type { Role } from "@/generated/prisma/enums";

/** Stateless session token (HS256 JWT). Kept free of Next.js imports so the proxy and tests can use it. */

export const SESSION_COOKIE = "ot_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export interface SessionPayload {
  userId: string;
  role: Role;
}

function key(secret: string) {
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key(secret));
}

export async function readSessionToken(token: string | undefined, secret: string): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") return null;
    return { userId: payload.sub, role: payload.role as Role };
  } catch {
    return null;
  }
}
