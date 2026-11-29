import "server-only";
import type { z } from "zod";
import type { candidateRegistrationSchema, organizationRegistrationSchema } from "@/lib/validators";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { FREE_MAIL_DOMAINS } from "@/server/domain/fraud-rules";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/server/auth/password";
import { recordAudit } from "./audit.service";
import { notifyAdmins } from "./notification.service";

export function emailDomain(email: string): string {
  return email.split("@")[1]?.toLowerCase() ?? "";
}

async function assertEmailAvailable(email: string) {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new AppError("CONFLICT", "An account with this e-mail already exists.", { email: ["Already registered."] });
}

export async function registerCandidate(input: z.infer<typeof candidateRegistrationSchema>) {
  await assertEmailAvailable(input.email);
  const passwordHash = await hashPassword(input.password);
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name: input.name, email: input.email, college: input.college, passwordHash, role: "CANDIDATE" },
      select: { id: true, role: true },
    });
    await recordAudit(tx, { actorId: user.id, action: "USER_REGISTERED", entityType: "USER", entityId: user.id, metadata: { role: "CANDIDATE" } });
    return user;
  });
}

/**
 * HR identity is tied to the organization's e-mail domain: an HR user's e-mail must belong
 * to the domain the organization registered. The first person from a new domain registers the
 * organization (COMPANY_ADMIN), which then awaits admin verification; later sign-ups join it as HR.
 */
export async function registerOrganizationUser(input: z.infer<typeof organizationRegistrationSchema>) {
  const domain = emailDomain(input.email);
  if (FREE_MAIL_DOMAINS.has(domain)) {
    throw new AppError("VALIDATION", "Use your official company e-mail address.", {
      email: ["Personal e-mail providers cannot represent an organization."],
    });
  }
  await assertEmailAvailable(input.email);
  const passwordHash = await hashPassword(input.password);
  const existingOrg = await db.organization.findUnique({ where: { domain }, select: { id: true, blacklisted: true } });

  if (existingOrg?.blacklisted) {
    throw new AppError("FORBIDDEN", "This organization is blacklisted and cannot accept new members.");
  }

  if (!existingOrg) {
    const missing: Record<string, string[]> = {};
    if (input.companyName.length < 2) missing.companyName = ["Company name is required to register a new organization."];
    if (input.registrationNumber.length < 5) missing.registrationNumber = ["A valid registration number (e.g. CIN) is required."];
    if (Object.keys(missing).length) throw new AppError("VALIDATION", "Your organization is new to OfferTrust – add its details.", missing);
  }

  return db.$transaction(async (tx) => {
    const organizationId =
      existingOrg?.id ??
      (
        await tx.organization.create({
          data: {
            name: input.companyName,
            domain,
            registrationNumber: input.registrationNumber,
            website: input.website || null,
          },
          select: { id: true },
        })
      ).id;
    const role = existingOrg ? "HR" : "COMPANY_ADMIN";
    const user = await tx.user.create({
      data: { name: input.name, email: input.email, passwordHash, role, organizationId },
      select: { id: true, role: true },
    });
    await recordAudit(tx, { actorId: user.id, action: "USER_REGISTERED", entityType: "USER", entityId: user.id, metadata: { role, organizationId } });
    if (!existingOrg) {
      await recordAudit(tx, { actorId: user.id, action: "ORGANIZATION_REGISTERED", entityType: "ORGANIZATION", entityId: organizationId, metadata: { domain } });
      await notifyAdmins(tx, {
        title: "Organization awaiting verification",
        body: `${input.companyName} (${domain}) registered and needs identity verification.`,
        link: "/admin/organizations",
      });
    }
    return user;
  });
}

/** Returns the user on success; uses a constant-time-ish path for unknown e-mails. */
export async function authenticate(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email }, select: { id: true, role: true, passwordHash: true } });
  const valid = user ? await verifyPassword(password, user.passwordHash) : await verifyAgainstDummy(password);
  if (!user || !valid) throw new AppError("UNAUTHORIZED", "Incorrect e-mail or password.");
  return { id: user.id, role: user.role };
}
