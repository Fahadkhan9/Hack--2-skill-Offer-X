"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { candidateRegistrationSchema, formToObject, loginSchema, organizationRegistrationSchema } from "@/lib/validators";
import { dashboardPathFor, endSession, startSession } from "@/server/auth/session";
import { AppError, runAction } from "@/server/errors";
import { clientIp } from "@/server/security/client-ip";
import { loginLimiter, registerLimiter, type RateLimiter } from "@/server/security/rate-limit";
import { authenticate, registerCandidate, registerOrganizationUser } from "@/server/services/account.service";

async function enforceRateLimit(limiter: RateLimiter, key: string) {
  const result = limiter.check(`${clientIp(await headers())}:${key}`);
  if (!result.allowed) {
    throw new AppError("RATE_LIMITED", `Too many attempts. Try again in ${Math.ceil(result.retryAfterSeconds / 60)} minute(s).`);
  }
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let destination = "/";
  const result = await runAction(async () => {
    const input = loginSchema.parse(formToObject(formData));
    await enforceRateLimit(loginLimiter, input.email);
    const user = await authenticate(input.email, input.password);
    await startSession(user.id, user.role);
    destination = dashboardPathFor(user.role);
    return { ok: true };
  });
  if (result?.ok) redirect(destination);
  return result;
}

export async function registerCandidateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    await enforceRateLimit(registerLimiter, "register");
    const user = await registerCandidate(candidateRegistrationSchema.parse(formToObject(formData)));
    await startSession(user.id, user.role);
    return { ok: true };
  });
  if (result?.ok) redirect("/candidate");
  return result;
}

export async function registerOrganizationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    await enforceRateLimit(registerLimiter, "register");
    const user = await registerOrganizationUser(organizationRegistrationSchema.parse(formToObject(formData)));
    await startSession(user.id, user.role);
    return { ok: true };
  });
  if (result?.ok) redirect("/hr");
  return result;
}

export async function logoutAction() {
  await endSession();
  redirect("/");
}
