// Edge/Proxy routing convenience redirect for Absensi
// Redirects unauthenticated browser requests to /login.
// NOTE: Real authentication and role authorization are enforced server-side in
// requirePageSession(), requireSession(), and requireRole().
// Governing Rule: R-02 (no em dashes)

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export const PUBLIC_PATHS = [
  "/login",
  "/setup",
  "/api/auth",
  "/iclock",
  "/api/health",
];

const PUBLIC_STATIC_ASSETS = new Set([
  "/favicon.ico",
  "/logo-james.png",
  "/icon-james.svg",
  "/robots.txt",
]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Bypass only Next.js internal build assets and explicitly listed public files
  if (pathname.startsWith("/_next/") || PUBLIC_STATIC_ASSETS.has(pathname)) {
    return NextResponse.next();
  }

  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (isPublic) {
    return NextResponse.next();
  }

  // Inspect session token cookie set by Better Auth
  const sessionToken =
    request.cookies.get("better-auth.session_token")?.value ||
    request.cookies.get("__Secure-better-auth.session_token")?.value;

  if (!sessionToken) {
    const loginUrl = new URL("/login", request.url);
    const callback = `${pathname}${search}`;
    if (callback && callback !== "/") {
      loginUrl.searchParams.set("callbackUrl", callback);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
