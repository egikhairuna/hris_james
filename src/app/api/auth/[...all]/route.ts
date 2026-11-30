// Better Auth Route Handler with Server-Side Sign-In Throttling & Lockout
// Governing Rule: R-02 (no em dashes)

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import {
  checkRateLimit,
  consumeRateLimit,
  recordFailedAttempt,
  resetRateLimit,
} from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

function extractClientIp(req: NextRequest): string {
  if (process.env.TRUSTED_PROXY === "true") {
    const xff = req.headers.get("x-forwarded-for");
    if (xff) {
      const hops = xff.split(",").map((s) => s.trim()).filter(Boolean);
      if (hops.length > 0) {
        return hops[hops.length - 1];
      }
    }
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }
  return "direct";
}

export const GET = handler.GET;

export async function POST(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  if (pathname.endsWith("/sign-in/email")) {
    const clientIp = extractClientIp(req);
    const ipLimit = consumeRateLimit(`auth_ip_${clientIp}`, 15, 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: "TOO_MANY_REQUESTS",
          message: `Terlalu banyak percobaan login. Coba lagi dalam ${ipLimit.retryAfterSec} detik.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSec) },
        }
      );
    }

    // Clone body to inspect target email for per-email lockout without consuming stream
    let normalizedEmail = "";
    try {
      const cloned = req.clone();
      const body = (await cloned.json()) as { email?: string };
      if (typeof body?.email === "string") {
        normalizedEmail = body.email.trim().toLowerCase();
      }
    } catch {
      // Malformed JSON will be handled by Better Auth
    }

    if (normalizedEmail) {
      const emailKey = `auth_email_${normalizedEmail}`;
      const emailLimit = checkRateLimit(emailKey, 5, 15 * 60 * 1000);
      if (!emailLimit.allowed) {
        return NextResponse.json(
          {
            error: "ACCOUNT_LOCKED",
            message: `Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${emailLimit.retryAfterSec} detik.`,
          },
          {
            status: 429,
            headers: { "Retry-After": String(emailLimit.retryAfterSec) },
          }
        );
      }

      const response = await handler.POST(req);
      if (response.ok) {
        resetRateLimit(emailKey);
      } else if (response.status === 400 || response.status === 401) {
        recordFailedAttempt(emailKey, 15 * 60 * 1000);
      }
      return response;
    }
  }

  return handler.POST(req);
}
