// ADMS Ingestion Service
// Handles idempotent punch storage, error isolation, unknown PIN queuing, and backfill.
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { parseAttlogPayload, parseUserInfoPayload, ParsedPunch, ParsedUserInfo } from "./parser";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "./date-utils";
import { publishLiveEvent } from "../live/events";
import { Device, DeviceStatus, EmployeeStatus, AttendanceStatus } from "@prisma/client";
import { ScheduleService } from "../attendance/schedule";

export interface IngestResult {
  totalLines: number;
  insertedPunches: number;
  duplicatePunches: number;
  errorCount: number;
  clockDriftWarning: boolean;
}

export class AdmsIngestService {
  /**
   * Ingests an ATTLOG batch from an ADMS terminal.
   */
  static async ingestAttlog(
    sn: string,
    rawBody: string | null | undefined,
    receivedAt: Date = new Date()
  ): Promise<IngestResult> {
    const parseResult = parseAttlogPayload(rawBody);

    // Find device
    const device = await prisma.device.findUnique({
      where: { sn },
    });

    const deviceId = device?.id;
    const deviceTz = device?.timezone || "Asia/Jakarta";
    const isDeviceActive = device?.status === DeviceStatus.ACTIVE;

    // Record syntax/format errors to IngestError table
    if (parseResult.errors.length > 0) {
      for (const err of parseResult.errors) {
        try {
          await prisma.ingestError.create({
            data: {
              deviceId: deviceId || null,
              sn,
              rawLine: err.rawLine,
              errorType: err.errorType,
              message: err.message,
              occurredAt: receivedAt,
            },
          });
        } catch (dbErr) {
          logger.error({ dbErr, sn }, "Failed to record ingest error to database");
        }
      }
    }

    if (!deviceId) {
      logger.warn({ sn }, "Ingesting ATTLOG for unregistered device; punches deferred");
      return {
        totalLines: parseResult.records.length + parseResult.errors.length,
        insertedPunches: 0,
        duplicatePunches: 0,
        errorCount: parseResult.errors.length,
        clockDriftWarning: false,
      };
    }

    if (device?.status === DeviceStatus.DISABLED) {
      logger.info({ sn }, "Ignored ATTLOG payload from DISABLED device");
      return {
        totalLines: parseResult.records.length + parseResult.errors.length,
        insertedPunches: 0,
        duplicatePunches: 0,
        errorCount: parseResult.errors.length,
        clockDriftWarning: false,
      };
    }

    let duplicates = 0;
    let hasClockDrift = false;

    // Sort punches by PIN and time to assist batch-level deduplication
    const sortedRecords = [...parseResult.records].sort((a, b) => {
      if (a.pin !== b.pin) return a.pin.localeCompare(b.pin);
      return a.punchTimeStr.localeCompare(b.punchTimeStr);
    });

    // Determine query bounds for DB-level deduplication window
    const timestampsUtc = sortedRecords.map((r) =>
      convertDeviceTimeToUtc(r.punchTimeStr, deviceTz).getTime()
    );
    const minTime = timestampsUtc.length > 0 ? new Date(Math.min(...timestampsUtc) - 60000) : new Date();
    const maxTime = timestampsUtc.length > 0 ? new Date(Math.max(...timestampsUtc) + 60000) : new Date();
    const distinctBatchPins = Array.from(new Set(sortedRecords.map((r) => r.pin)));

    const existingDbPunches = await prisma.punch.findMany({
      where: {
        pin: { in: distinctBatchPins },
        punchTime: { gte: minTime, lte: maxTime },
      },
      select: {
        pin: true,
        punchTime: true,
        deviceId: true,
      },
    });

    const dbPunchesByPin = new Map<string, number[]>();
    for (const p of existingDbPunches) {
      const list = dbPunchesByPin.get(p.pin) || [];
      list.push(p.punchTime.getTime());
      dbPunchesByPin.set(p.pin, list);
    }

    // Map to track last accepted tap per PIN within this batch (1 minute dedup window)
    const acceptedTapsPerPin: Record<string, number[]> = {};

    interface ValidPunchItem {
      deviceId: string;
      pin: string;
      punchTime: Date;
      receivedAt: Date;
      rawStatus: number | null;
      rawVerify: number | null;
      rawLine: string;
    }

    const punchesToInsert: ValidPunchItem[] = [];

    for (const record of sortedRecords) {
      const punchTimeUtc = convertDeviceTimeToUtc(record.punchTimeStr, deviceTz);
      const timeMs = punchTimeUtc.getTime();

      // Check clock drift (> 5 minutes difference for punches arriving currently)
      const diffMs = Math.abs(receivedAt.getTime() - timeMs);
      if (diffMs > 5 * 60 * 1000) {
        hasClockDrift = true;
      }

      // Check 1-minute deduplication against database punches
      const dbTimes = dbPunchesByPin.get(record.pin) || [];
      const hasDbCollision = dbTimes.some((t) => Math.abs(t - timeMs) < 60 * 1000);
      if (hasDbCollision) {
        duplicates++;
        continue;
      }

      // Check 1-minute deduplication against earlier punches accepted in this batch
      const batchTimes = acceptedTapsPerPin[record.pin] || [];
      const hasBatchCollision = batchTimes.some((t) => Math.abs(t - timeMs) < 60 * 1000);
      if (hasBatchCollision) {
        duplicates++;
        continue;
      }

      // Valid punch to insert
      punchesToInsert.push({
        deviceId,
        pin: record.pin,
        punchTime: punchTimeUtc,
        receivedAt,
        rawStatus: record.rawStatus,
        rawVerify: record.rawVerify,
        rawLine: record.rawLine,
      });

      if (!acceptedTapsPerPin[record.pin]) {
        acceptedTapsPerPin[record.pin] = [];
      }
      acceptedTapsPerPin[record.pin].push(timeMs);
    }

    const activeEmployeesToRecompute: { employeeId: string; dates: Date[] }[] = [];

    // Execute punch insertion and employee discovery inside a single atomic transaction
    await prisma.$transaction(async (tx) => {
      if (punchesToInsert.length > 0) {
        await tx.punch.createMany({
          data: punchesToInsert,
          skipDuplicates: true,
        });
      }

      // If device is ACTIVE, process employee registration and plan recomputations
      if (isDeviceActive && punchesToInsert.length > 0) {
        const distinctInsertedPins = Array.from(new Set(punchesToInsert.map((p) => p.pin)));

        const [existingEmployees, existingAliases] = await Promise.all([
          tx.employee.findMany({
            where: { pin: { in: distinctInsertedPins } },
            include: { pinAliases: true },
          }),
          tx.employeePinAlias.findMany({
            where: { pin: { in: distinctInsertedPins } },
            include: { employee: { include: { pinAliases: true } } },
          }),
        ]);

        const pinToEmp = new Map<string, (typeof existingEmployees)[number]>();
        for (const emp of existingEmployees) {
          pinToEmp.set(emp.pin, emp);
        }
        for (const a of existingAliases) {
          if (a.employee) {
            pinToEmp.set(a.pin, a.employee);
          }
        }

        const activeEmpDatesMap = new Map<string, Set<string>>();

        for (const pin of distinctInsertedPins) {
          const emp = pinToEmp.get(pin);
          if (!emp) {
            // Unknown PIN on ACTIVE device: create pending employee (do NOT compute attendance)
            await tx.employee.create({
              data: {
                pin,
                name: `Karyawan ${pin}`,
                status: EmployeeStatus.PENDING,
              },
            });
            logger.info({ pin }, "Auto-enrolled unknown PIN into Menunggu ACC queue");
          } else if (emp.status === EmployeeStatus.ACTIVE) {
            // Active employee: collect affected business dates for AttendanceDay recomputation
            const empPunches = punchesToInsert.filter((p) => {
              return p.pin === emp.pin || emp.pinAliases?.some((a) => a.pin === p.pin);
            });
            for (const p of empPunches) {
              const dStr = getBusinessDateStr(p.punchTime, deviceTz);
              if (!activeEmpDatesMap.has(emp.id)) {
                activeEmpDatesMap.set(emp.id, new Set());
              }
              activeEmpDatesMap.get(emp.id)!.add(dStr);
            }
          }
        }

        for (const [empId, dateStrs] of activeEmpDatesMap.entries()) {
          const dates = Array.from(dateStrs).map((dStr) => new Date(`${dStr}T00:00:00.000Z`));
          activeEmployeesToRecompute.push({ employeeId: empId, dates });
        }
      }
    });

    // Recompute AttendanceDay for affected active employees using pure rules engine
    for (const item of activeEmployeesToRecompute) {
      try {
        await ScheduleService.recomputeEmployeeDays(item.employeeId, item.dates, deviceTz);
      } catch (recomputeErr) {
        logger.error({ recomputeErr, employeeId: item.employeeId }, "Failed to recompute attendance after punch ingestion");
      }
    }

    // AFTER transaction commit: publish live events to connected SSE clients
    for (const p of punchesToInsert) {
      publishLiveEvent("TAP", {
        pin: p.pin,
        punchTime: p.punchTime.toISOString(),
        deviceId: p.deviceId,
        sn,
        rawStatus: p.rawStatus,
        rawVerify: p.rawVerify,
      });
    }

    logger.info(
      { sn, inserted: punchesToInsert.length, duplicates, errors: parseResult.errors.length },
      "Completed ATTLOG batch ingestion"
    );

    return {
      totalLines: parseResult.records.length + parseResult.errors.length,
      insertedPunches: punchesToInsert.length,
      duplicatePunches: duplicates,
      errorCount: parseResult.errors.length,
      clockDriftWarning: hasClockDrift,
    };
  }

  /**
   * Ingests USERINFO / OPERLOG payload to update employee names and metadata.
   * Only active devices process employee mutations; unknown/pending devices store raw only.
   */
  static async ingestUserInfo(
    sn: string,
    rawBody: string | null | undefined
  ): Promise<{ updated: number; created: number }> {
    const device = await prisma.device.findUnique({ where: { sn } });
    if (!device || device.status !== DeviceStatus.ACTIVE) {
      logger.info({ sn, status: device?.status }, "Deferred USERINFO processing: device is not ACTIVE");
      return { updated: 0, created: 0 };
    }

    const parseResult = parseUserInfoPayload(rawBody);
    let updated = 0;
    let created = 0;

    for (const record of parseResult.records) {
      const existing = await prisma.employee.findUnique({
        where: { pin: record.pin },
      });

      const alias = existing
        ? null
        : await prisma.employeePinAlias.findUnique({
            where: { pin: record.pin },
            include: { employee: true },
          });

      const matchedEmployee = existing || alias?.employee;

      if (matchedEmployee) {
        // If employee has a placeholder name or is still pending, update with real machine name
        if (
          (matchedEmployee.name.startsWith("Karyawan ") || matchedEmployee.status === EmployeeStatus.PENDING) &&
          record.name &&
          record.name !== matchedEmployee.name
        ) {
          await prisma.employee.update({
            where: { id: matchedEmployee.id },
            data: { name: record.name },
          });
          updated++;
        }
      } else {
        // Create new pending employee with the name provided by device
        await prisma.employee.create({
          data: {
            pin: record.pin,
            name: record.name,
            status: EmployeeStatus.PENDING,
          },
        });
        created++;
      }
    }

    logger.info({ sn, updated, created }, "Processed USERINFO payload");
    return { updated, created };
  }

  /**
   * Backfills AttendanceDay records for an employee using the pure calculation engine.
   */
  static async backfillEmployeeAttendance(
    employeeId: string,
    timezone = "Asia/Jakarta"
  ): Promise<number> {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { pinAliases: true },
    });

    if (!employee) {
      throw new Error(`Employee with ID ${employeeId} not found`);
    }

    // Retrieve all punches for this employee PIN and all associated aliases
    const allPins = [employee.pin, ...(employee.pinAliases?.map((a) => a.pin) ?? [])];
    const punches = await prisma.punch.findMany({
      where: { pin: { in: allPins } },
      orderBy: { punchTime: "asc" },
    });

    if (punches.length === 0) {
      return 0;
    }

    // Determine all distinct business dates from the stored punches
    const uniqueDateStrs = new Set<string>();
    for (const p of punches) {
      uniqueDateStrs.add(getBusinessDateStr(p.punchTime, timezone));
    }

    const dates = Array.from(uniqueDateStrs).map(
      (dStr) => new Date(`${dStr}T00:00:00.000Z`)
    );

    // Call pure attendance engine via ScheduleService to compute full metrics
    const computedDays = await ScheduleService.recomputeEmployeeDays(
      employeeId,
      dates,
      timezone
    );

    logger.info(
      { employeeId, pin: employee.pin, computedDays },
      "Completed pure attendance backfill for employee"
    );

    return computedDays;
  }
}
