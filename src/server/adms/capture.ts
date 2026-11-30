// Raw ADMS Telemetry Capture Service
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { RawDeviceRequest } from "./types";
import { Device, DeviceStatus } from "@prisma/client";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB cap
const MAX_PENDING_DEVICES = 20;
const MAX_RAW_PER_DEVICE_PER_HOUR = 120;
const PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1000;

const globalForAdmsCapture = globalThis as unknown as {
  lastAdmsPruneAt?: number;
  rawHourlyCounter?: Map<string, { hourKey: string; count: number }>;
};

function getRawHourlyCounter() {
  if (!globalForAdmsCapture.rawHourlyCounter) {
    globalForAdmsCapture.rawHourlyCounter = new Map();
  }
  return globalForAdmsCapture.rawHourlyCounter;
}

function shouldStoreRawRow(sn: string | null, req: RawDeviceRequest): boolean {
  // Skip storing empty /iclock/getrequest polls (no INFO param and no body)
  if (req.path === "/iclock/getrequest" && !req.rawBody && !req.query.INFO && !req.query.info) {
    return false;
  }

  if (!sn) return false;
  const hourKey = new Date().toISOString().slice(0, 13);
  const map = getRawHourlyCounter();
  const entry = map.get(sn);
  if (!entry || entry.hourKey !== hourKey) {
    map.set(sn, { hourKey, count: 1 });
    return true;
  }
  if (entry.count >= MAX_RAW_PER_DEVICE_PER_HOUR) {
    return false;
  }
  entry.count++;
  return true;
}

export class AdmsCaptureService {
  /**
   * Records raw incoming request and auto-registers or updates device status.
   */
  static async captureRequest(req: RawDeviceRequest): Promise<{
    device: Device | null;
    rawRequestId: string;
    dropped?: boolean;
  }> {
    const sn = req.query.SN || req.query.sn || null;

    // Trigger daily background prune with advisory lock (non-blocking)
    void this.maybeRunScheduledPrune();

    // Truncate raw body if it exceeds 1MB to prevent memory exhaustion
    let safeBody = req.rawBody;
    if (safeBody && safeBody.length > MAX_BODY_BYTES) {
      safeBody = safeBody.slice(0, MAX_BODY_BYTES) + "\n...[TRUNCATED_AT_1MB]";
      logger.warn({ sn, size: req.rawBody?.length }, "ADMS payload exceeded 1MB, truncated");
    }

    try {
      let device: Device | null = null;

      if (sn) {
        // Find existing device or auto-register as PENDING (up to cap)
        device = await prisma.device.findUnique({
          where: { sn },
        });

        if (device && device.status === DeviceStatus.DISABLED) {
          logger.info({ sn }, "Ignored request from DISABLED device: storing nothing");
          return { device, rawRequestId: "" };
        }

        const pushver = req.query.pushver || req.query.PushVer || null;
        const firmware = req.query.language || null;

        if (!device) {
          const pendingCount = await prisma.device.count({
            where: { status: DeviceStatus.PENDING },
          });
          if (pendingCount >= MAX_PENDING_DEVICES) {
            logger.warn({ sn, pendingCount }, "Pending device cap reached: dropping unknown SN");
            return { device: null, rawRequestId: "", dropped: true };
          }

          device = await prisma.device.create({
            data: {
              sn,
              name: `Terminal ${sn}`,
              status: DeviceStatus.PENDING,
              lastSeenAt: req.receivedAt,
              lastIp: req.sourceIp,
              pushver,
              firmware,
            },
          });
          logger.info({ sn, id: device.id }, "Auto-registered unknown ADMS terminal as PENDING");
        } else {
          device = await prisma.device.update({
            where: { id: device.id },
            data: {
              lastSeenAt: req.receivedAt,
              lastIp: req.sourceIp,
              pushver: pushver ?? device.pushver,
              firmware: firmware ?? device.firmware,
            },
          });
        }
      }

      if (!shouldStoreRawRow(sn, req)) {
        return { device, rawRequestId: "" };
      }

      // Record in device_raw_request
      const rawRecord = await prisma.deviceRawRequest.create({
        data: {
          deviceId: device?.id ?? null,
          sn,
          method: req.method,
          path: req.path,
          query: req.query,
          headers: req.headers,
          rawBody: safeBody,
          sourceIp: req.sourceIp,
          receivedAt: req.receivedAt,
        },
      });

      return { device, rawRequestId: rawRecord.id };
    } catch (error) {
      logger.error({ err: error, sn, path: req.path }, "Failed to persist raw ADMS request");
      // Fallback: return dummy id so caller can still reply safely without crashing
      return { device: null, rawRequestId: "fallback-error" };
    }
  }

  /**
   * Runs daily retention pruning guarded by a Postgres advisory lock.
   */
  static async maybeRunScheduledPrune(): Promise<void> {
    const now = Date.now();
    if (
      globalForAdmsCapture.lastAdmsPruneAt &&
      now - globalForAdmsCapture.lastAdmsPruneAt < PRUNE_INTERVAL_MS
    ) {
      return;
    }
    globalForAdmsCapture.lastAdmsPruneAt = now;

    try {
      const retentionDays = Math.max(
        1,
        parseInt(process.env.ADMS_RAW_RETENTION_DAYS || "14", 10) || 14
      );
      const lockRows = await prisma.$queryRaw<{ pg_try_advisory_lock: boolean }[]>`
        SELECT pg_try_advisory_lock(74829202)
      `;
      if (!lockRows?.[0]?.pg_try_advisory_lock) return;

      try {
        const deleted = await this.pruneOldRawRequests(retentionDays);
        if (deleted > 0) {
          logger.info({ deleted, retentionDays }, "Pruned expired ADMS raw request logs");
        }
      } finally {
        await prisma.$queryRaw`SELECT pg_advisory_unlock(74829202)`;
      }
    } catch {
      // Non-blocking background maintenance
    }
  }

  /**
   * Prunes raw requests older than specified retention days (default 14 days per Section 2).
   */
  static async pruneOldRawRequests(retentionDays = 14): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retentionDays);

    const deleted = await prisma.deviceRawRequest.deleteMany({
      where: {
        receivedAt: {
          lt: cutoff,
        },
      },
    });

    return deleted.count;
  }
}
