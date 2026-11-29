import { getCurrentUser } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { getOfferDocument } from "@/server/services/offer.service";

/** Streams an offer letter to an authorized viewer. Documents are never publicly addressable. */
export async function GET(_request: Request, ctx: RouteContext<"/api/offers/[id]/document">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  try {
    const doc = await getOfferDocument(user, id);
    return new Response(Buffer.from(doc.bytes), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${doc.fileName.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return new Response("Not found", { status: 404 });
    throw error;
  }
}
