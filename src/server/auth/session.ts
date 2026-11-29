import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { createSessionToken, readSessionToken, SESSION_COOKIE, SESSION_TTL_SECONDS } from "./session-token";

/**
 * Data Access Layer for authentication. Every page and action authorizes through
 * these helpers; the proxy only performs an optimistic redirect.
 */

export async function startSession(userId: string, role: Role) {
  const token = await createSessionToken({ userId, role }, env().SESSION_SECRET);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string | null;
  organizationVerified: boolean;
  blacklisted: boolean;
};

/** Reads the session and re-loads the user from the DB (so role/blacklist changes apply immediately). Memoized per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await readSessionToken(token, env().SESSION_SECRET);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      organizationId: true,
      blacklisted: true,
      organization: { select: { verificationStatus: true, blacklisted: true } },
    },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    organizationVerified: user.organization?.verificationStatus === "VERIFIED" && !user.organization.blacklisted,
    blacklisted: user.blacklisted || Boolean(user.organization?.blacklisted),
  };
});

/** For pages: redirects to login when signed out, or to the user's own dashboard when the role doesn't match. */
export async function requirePageUser(roles?: readonly Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}

/** For server actions: throws an AppError instead of redirecting. */
export async function requireActionUser(roles?: readonly Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHORIZED", "Your session has expired. Please sign in again.");
  if (roles && !roles.includes(user.role)) throw new AppError("FORBIDDEN", "You do not have permission to do that.");
  return user;
}

export const ORG_ROLES = ["HR", "COMPANY_ADMIN"] as const satisfies readonly Role[];
export const REVIEWER_ROLES = ["ADMIN", "COORDINATOR"] as const satisfies readonly Role[];

/** HR / company admins of a verified, non-blacklisted organization. */
export async function requireVerifiedOrgUser(): Promise<CurrentUser & { organizationId: string }> {
  const user = await requireActionUser(ORG_ROLES);
  if (!user.organizationId || !user.organizationVerified) {
    throw new AppError("FORBIDDEN", "Your organization must be verified before you can do this.");
  }
  if (user.blacklisted) throw new AppError("FORBIDDEN", "This account is blacklisted. You can file an appeal.");
  return user as CurrentUser & { organizationId: string };
}

export function dashboardPathFor(role: Role): string {
  switch (role) {
    case "CANDIDATE":
      return "/candidate";
    case "HR":
    case "COMPANY_ADMIN":
      return "/hr";
    case "COORDINATOR":
      return "/coordinator";
    case "ADMIN":
      return "/admin";
  }
}
