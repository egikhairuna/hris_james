"use server";

// Server Actions for Login Rate Limiting and Generic Message Enforcement
// Governing Rule: R-02 (no em dashes)

import { headers } from "next/headers";
import { checkRateLimit, recordFailedAttempt, resetRateLimit } from "@/lib/rate-limit";

export async function checkLoginAttempt(email: string): Promise<{ allowed: boolean; error?: string }> {
  const reqHeaders = await headers();
  const ip = reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const key = `${ip}:${email.trim().toLowerCase()}`;

  const rate = checkRateLimit(key, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return {
      allowed: false,
      error: `Terlalu banyak percobaan masuk yang gagal. Silakan coba kembali dalam ${rate.retryAfterSec} detik.`,
    };
  }
  return { allowed: true };
}

export async function recordLoginAttemptFailure(email: string): Promise<void> {
  const reqHeaders = await headers();
  const ip = reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const key = `${ip}:${email.trim().toLowerCase()}`;
  recordFailedAttempt(key, 15 * 60 * 1000);
}

export async function recordLoginAttemptSuccess(email: string): Promise<void> {
  const reqHeaders = await headers();
  const ip = reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const key = `${ip}:${email.trim().toLowerCase()}`;
  resetRateLimit(key);
}
