import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/server/auth/session-token";

/**
 * Optimistic check only: bounce visitors without a valid session away from app pages early.
 * Real authorization (roles, ownership, consent) happens in the data access layer on every request.
 */
export async function proxy(request: NextRequest) {
  const secret = process.env.SESSION_SECRET;
  const session = secret ? await readSessionToken(request.cookies.get(SESSION_COOKIE)?.value, secret) : null;
  if (!session) {
    const login = new URL("/login", request.url);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/candidate/:path*",
    "/hr/:path*",
    "/admin/:path*",
    "/coordinator/:path*",
    "/offers/:path*",
    "/review/:path*",
    "/insights/:path*",
    "/reports/:path*",
    "/appeals/:path*",
    "/notifications/:path*",
  ],
};
