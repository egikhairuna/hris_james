// Raw ADMS Telemetry Capture Service
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { RawDeviceRequest } from "./types";
import { Device, DeviceStatus } from "@prisma/client";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB cap per Section 2

export class AdmsCaptureService {
  /**
   * Records raw incoming request and auto-registers or updates device status.
   */
  static async captureRequest(req: RawDeviceRequest): Promise<{
    device: Device | null;
    rawRequestId: string;
  }> {
    const sn = req.query.SN || req.query.sn || null;

    // Truncate raw body if it exceeds 1MB to prevent memory exhaustion
    let safeBody = req.rawBody;
    if (safeBody && safeBody.length > MAX_BODY_BYTES) {
      safeBody = safeBody.slice(0, MAX_BODY_BYTES) + "\n...[TRUNCATED_AT_1MB]";
      logger.warn({ sn, size: req.rawBody?.length }, "ADMS payload exceeded 1MB, truncated");
    }

    try {
      let device: Device | null = null;

      if (sn) {
        // Find existing device or auto-register as PENDING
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
