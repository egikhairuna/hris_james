// In-memory sliding window rate limiter for login protection
// Governing Rule: R-02 (no em dashes)

interface RateLimitRecord {
  timestamps: number[];
}

const attemptsMap = new Map<string, RateLimitRecord>();

// Clean up stale records periodically
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupStale(windowMs: number) {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;

  for (const [key, record] of attemptsMap.entries()) {
    const valid = record.timestamps.filter((t) => now - t < windowMs);
    if (valid.length === 0) {
      attemptsMap.delete(key);
    } else {
      record.timestamps = valid;
    }
  }
}

export function checkRateLimit(
  key: string,
  limit = 5,
  windowMs = 15 * 60 * 1000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  cleanupStale(windowMs);
  const now = Date.now();
  const record = attemptsMap.get(key);

  if (!record) {
    return { allowed: true, remaining: limit, retryAfterSec: 0 };
  }

  const validTimestamps = record.timestamps.filter((t) => now - t < windowMs);
  record.timestamps = validTimestamps;

  if (validTimestamps.length >= limit) {
    const oldest = validTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  return {
    allowed: true,
    remaining: limit - validTimestamps.length,
    retryAfterSec: 0,
  };
}

export function recordFailedAttempt(key: string, windowMs = 15 * 60 * 1000): void {
  const now = Date.now();
  const record = attemptsMap.get(key) || { timestamps: [] };
  record.timestamps.push(now);
  record.timestamps = record.timestamps.filter((t) => now - t < windowMs);
  attemptsMap.set(key, record);
}

export function consumeRateLimit(
  key: string,
  limit = 5,
  windowMs = 60 * 1000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  cleanupStale(windowMs);
  const now = Date.now();
  const record = attemptsMap.get(key) || { timestamps: [] };
  const validTimestamps = record.timestamps.filter((t) => now - t < windowMs);

  if (validTimestamps.length >= limit) {
    const oldest = validTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  validTimestamps.push(now);
  record.timestamps = validTimestamps;
  attemptsMap.set(key, record);

  return {
    allowed: true,
    remaining: limit - validTimestamps.length,
    retryAfterSec: 0,
  };
}

export function resetRateLimit(key: string): void {
  attemptsMap.delete(key);
}
