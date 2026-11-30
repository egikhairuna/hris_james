// Shared HTTP Security Guards for Unauthenticated ADMS (/iclock/*) Endpoints
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/rate-limit";

export const MAX_ADMS_BODY_BYTES = 1024 * 1024; // 1 MB hard cap
const SN_REGEX = /^[A-Za-z0-9_-]{4,64}$/;

const SENSITIVE_HEADERS = new Set([
  "cookie",
  "set-cookie",
  "authorization",
  "proxy-authorization",
  "x-api-key",
]);

/**
 * Only trusts x-forwarded-for / x-real-ip when TRUSTED_PROXY=true.
 * Takes the last hop added by our own reverse proxy (Nginx/Caddy).
 */
export function extractTrustedClientIp(req: NextRequest): string {
  if (process.env.TRUSTED_PROXY === "true") {
    const xff = req.headers.get("x-forwarded-for");
    if (xff) {
      const hops = xff
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (hops.length > 0) {
        return hops[hops.length - 1];
      }
    }
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }
  return "direct";
}

/**
 * Validates ADMS device serial number format (4-64 alphanumeric, dash, underscore).
 */
export function validateDeviceSn(sn: string | null | undefined): string | null {
  if (!sn) return null;
  const trimmed = sn.trim();
  if (!SN_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Returns request headers with sensitive credentials stripped.
 */
export function stripSensitiveHeaders(headers: Headers): Record<string, string> {
  const safe: Record<string, string> = {};
  headers.forEach((val, key) => {
    if (!SENSITIVE_HEADERS.has(key.toLowerCase())) {
      safe[key] = val;
    }
  });
  return safe;
}

/**
 * Enforces per-IP and per-SN sliding-window rate limits on ADMS endpoints.
 */
export function checkAdmsRateLimit(ip: string, sn: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const ipCheck = consumeRateLimit(`adms_ip_${ip}`, 120, 60 * 1000);
  if (!ipCheck.allowed) {
    return { allowed: false, retryAfterSec: ipCheck.retryAfterSec };
  }

  const snCheck = consumeRateLimit(`adms_sn_${sn}`, 60, 60 * 1000);
  if (!snCheck.allowed) {
    return { allowed: false, retryAfterSec: snCheck.retryAfterSec };
  }

  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Reads request body as UTF-8 text while enforcing a streaming byte limit before full buffering.
 */
export async function readBoundedBody(
  req: NextRequest,
  maxBytes = MAX_ADMS_BODY_BYTES
): Promise<{ body: string | null; tooLarge: boolean }> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = parseInt(contentLengthHeader, 10);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      return { body: null, tooLarge: true };
    }
  }

  if (!req.body) {
    return { body: null, tooLarge: false };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return { body: null, tooLarge: true };
        }
        chunks.push(value);
      }
    }
  } catch {
    return { body: null, tooLarge: false };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    body: new TextDecoder("utf-8").decode(combined),
    tooLarge: false,
  };
}
