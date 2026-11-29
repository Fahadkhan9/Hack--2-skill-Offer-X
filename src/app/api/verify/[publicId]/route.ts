import { headers } from "next/headers";
import { clientIp } from "@/server/security/client-ip";
import { publicVerifyLimiter } from "@/server/security/rate-limit";
import { verifyPublicOffer } from "@/server/services/offer.service";

/** Public JSON verification endpoint (e.g. for QR scanners or ATS integrations). Never returns compensation. */
export async function GET(_request: Request, ctx: RouteContext<"/api/verify/[publicId]">) {
  const limit = publicVerifyLimiter.check(clientIp(await headers()));
  if (!limit.allowed) {
    return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }
  const { publicId } = await ctx.params;
  const result = await verifyPublicOffer(publicId);
  if (!result) return Response.json({ found: false }, { status: 404 });
  return Response.json({ found: true, ...result }, { headers: { "Cache-Control": "no-store" } });
}
