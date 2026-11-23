// Device Reconciliation Service
// Runs upon device approval: converts stored raw punches and USERINFO into pending employees
// and recomputes attendance for affected active employees.
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { EmployeeStatus } from "@prisma/client";
import { parseUserInfoPayload } from "./parser";
import { AdmsIngestService } from "./ingest";

export class AdmsReconcileService {
  /**
   * Reconciles all data captured while a device was PENDING.
   */
  static async reconcileDeviceData(deviceId: string): Promise<{
    createdPendingCount: number;
    recomputedActiveCount: number;
  }> {
    const device = await prisma.device.findUnique({
      where: { id: deviceId },
    });

    if (!device) {
      logger.warn({ deviceId }, "Cannot reconcile: device not found");
      return { createdPendingCount: 0, recomputedActiveCount: 0 };
    }

    // 1. Gather distinct PINs from punches recorded for this device
    const devicePunches = await prisma.punch.findMany({
      where: { deviceId },
      select: { pin: true },
      distinct: ["pin"],
    });

    // 2. Gather names from USERINFO requests stored in deviceRawRequest
    const rawUserRequests = await prisma.deviceRawRequest.findMany({
      where: {
        sn: device.sn,
        rawBody: { contains: "USER PIN=" },
      },
      select: { rawBody: true },
      orderBy: { receivedAt: "desc" },
    });

    const namesByPin = new Map<string, string>();
    for (const raw of rawUserRequests) {
      if (raw.rawBody) {
        const parsed = parseUserInfoPayload(raw.rawBody);
        for (const rec of parsed.records) {
          if (rec.name && !rec.name.startsWith("Karyawan ") && !namesByPin.has(rec.pin)) {
            namesByPin.set(rec.pin, rec.name);
          }
        }
      }
    }

    const allDistinctPins = new Set<string>();
    for (const p of devicePunches) {
      allDistinctPins.add(p.pin);
    }
    for (const pin of namesByPin.keys()) {
      allDistinctPins.add(pin);
    }

    let createdPendingCount = 0;
    const activeEmployeeIdsToRecompute = new Set<string>();

    for (const pin of allDistinctPins) {
      const existing = await prisma.employee.findUnique({
        where: { pin },
        include: { pinAliases: true },
      });

      const alias = existing
        ? null
        : await prisma.employeePinAlias.findUnique({
            where: { pin },
            include: { employee: true },
          });

      const matchedEmployee = existing || alias?.employee;

      if (!matchedEmployee) {
        const name = namesByPin.get(pin) || `Karyawan ${pin}`;
        await prisma.employee.create({
          data: {
            pin,
            name,
            status: EmployeeStatus.PENDING,
          },
        });
        createdPendingCount++;
      } else if (matchedEmployee.status === EmployeeStatus.ACTIVE) {
        activeEmployeeIdsToRecompute.add(matchedEmployee.id);
      }
    }

    // 3. For any active employees with stored punches, recompute attendance days
    for (const empId of activeEmployeeIdsToRecompute) {
      try {
        await AdmsIngestService.backfillEmployeeAttendance(empId, device.timezone);
      } catch (backfillErr) {
        logger.error({ backfillErr, empId }, "Failed to backfill attendance during device reconcile");
      }
    }

    logger.info(
      {
        deviceId,
        sn: device.sn,
        createdPendingCount,
        recomputedActiveCount: activeEmployeeIdsToRecompute.size,
      },
      "Device reconciliation completed successfully"
    );

    return {
      createdPendingCount,
      recomputedActiveCount: activeEmployeeIdsToRecompute.size,
    };
  }
}
