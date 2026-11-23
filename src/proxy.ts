// Edge/Proxy routing protection for Absensi
// Redirects unauthenticated requests to /login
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

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Bypass public endpoints and internal Next.js assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    pathname.match(/\.(png|jpg|jpeg|gif|webp|svg|ico|css|js)$/)
  ) {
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
