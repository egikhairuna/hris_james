// ADMS Ingestion Service
// Handles idempotent punch storage, error isolation, unknown PIN queuing, and backfill.
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { parseAttlogPayload, parseUserInfoPayload, ParsedPunch, ParsedUserInfo } from "./parser";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "./date-utils";
import { publishLiveEvent } from "../live/events";
import { Device, DeviceStatus, EmployeeStatus, AttendanceStatus } from "@prisma/client";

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

    let inserted = 0;
    let duplicates = 0;
    let hasClockDrift = false;

    // Sort punches by PIN and time to assist batch-level deduplication
    const sortedRecords = [...parseResult.records].sort((a, b) => {
      if (a.pin !== b.pin) return a.pin.localeCompare(b.pin);
      return a.punchTimeStr.localeCompare(b.punchTimeStr);
    });

    // Map to track last accepted tap per PIN within this batch (1 minute dedup window)
    const lastTapPerPin: Record<string, number> = {};

    for (const record of sortedRecords) {
      const punchTimeUtc = convertDeviceTimeToUtc(record.punchTimeStr, deviceTz);

      // Check clock drift (> 5 minutes difference for punches arriving currently)
      const diffMs = Math.abs(receivedAt.getTime() - punchTimeUtc.getTime());
      if (diffMs > 5 * 60 * 1000) {
        hasClockDrift = true;
      }

      // 1-minute duplicate collapsing for identical PIN
      const prevTapTime = lastTapPerPin[record.pin];
      if (prevTapTime !== undefined && Math.abs(punchTimeUtc.getTime() - prevTapTime) < 60 * 1000) {
        duplicates++;
        continue;
      }

      // Check if punch already exists in database (Idempotent check)
      const existing = await prisma.punch.findUnique({
        where: {
          deviceId_pin_punchTime: {
            deviceId,
            pin: record.pin,
            punchTime: punchTimeUtc,
          },
        },
      });

      if (existing) {
        duplicates++;
        lastTapPerPin[record.pin] = punchTimeUtc.getTime();
        continue;
      }

      // Insert new punch
      await prisma.punch.create({
        data: {
          deviceId,
          pin: record.pin,
          punchTime: punchTimeUtc,
          receivedAt,
          rawStatus: record.rawStatus,
          rawVerify: record.rawVerify,
          rawLine: record.rawLine,
        },
      });

      inserted++;
      lastTapPerPin[record.pin] = punchTimeUtc.getTime();

      // Publish live tap event to connected SSE clients
      publishLiveEvent("TAP", {
        pin: record.pin,
        punchTime: punchTimeUtc.toISOString(),
        deviceId,
        sn,
        rawStatus: record.rawStatus,
        rawVerify: record.rawVerify,
      });

      // If device is ACTIVE, ensure employee exists (auto-queue unknown PIN to PENDING)
      if (isDeviceActive) {
        const employee = await prisma.employee.findUnique({
          where: { pin: record.pin },
        });

        const alias = employee
          ? null
          : await prisma.employeePinAlias.findUnique({
              where: { pin: record.pin },
            });

        if (!employee && !alias) {
          await prisma.employee.create({
            data: {
              pin: record.pin,
              name: `Karyawan ${record.pin}`,
              status: EmployeeStatus.PENDING,
            },
          });
          logger.info({ pin: record.pin }, "Auto-enrolled unknown PIN into Menunggu ACC queue");
        }
      }
    }

    logger.info(
      { sn, inserted, duplicates, errors: parseResult.errors.length },
      "Completed ATTLOG batch ingestion"
    );

    return {
      totalLines: parseResult.records.length + parseResult.errors.length,
      insertedPunches: inserted,
      duplicatePunches: duplicates,
      errorCount: parseResult.errors.length,
      clockDriftWarning: hasClockDrift,
    };
  }

  /**
   * Ingests USERINFO / OPERLOG payload to update employee names and metadata.
   */
  static async ingestUserInfo(
    sn: string,
    rawBody: string | null | undefined
  ): Promise<{ updated: number; created: number }> {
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
        // If employee has a default placeholder name, update with device name
        if (matchedEmployee.name.startsWith("Karyawan ") && record.name !== matchedEmployee.name) {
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
   * Backfills AttendanceDay records for an employee from all their stored punches.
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

    // Group punches by business date (YYYY-MM-DD in specified timezone)
    const punchesByDate: Record<string, typeof punches> = {};
    for (const p of punches) {
      const dateStr = getBusinessDateStr(p.punchTime, timezone);
      if (!punchesByDate[dateStr]) {
        punchesByDate[dateStr] = [];
      }
      punchesByDate[dateStr].push(p);
    }

    let backfilledDays = 0;

    for (const [dateStr, dayPunches] of Object.entries(punchesByDate)) {
      const firstIn = dayPunches[0].punchTime;
      const lastOut = dayPunches.length > 1 ? dayPunches[dayPunches.length - 1].punchTime : null;
      const dateObj = new Date(`${dateStr}T00:00:00.000Z`);

      // Determine initial status based on punch count
      const status: AttendanceStatus =
        dayPunches.length >= 2 ? AttendanceStatus.PRESENT : AttendanceStatus.INCOMPLETE;

      await prisma.attendanceDay.upsert({
        where: {
          employeeId_date: {
            employeeId,
            date: dateObj,
          },
        },
        create: {
          employeeId,
          date: dateObj,
          firstIn,
          lastOut,
          rawPunchCount: dayPunches.length,
          status,
          flags: dayPunches.length === 1 ? ["INCOMPLETE_PUNCH"] : [],
        },
        update: {
          firstIn,
          lastOut,
          rawPunchCount: dayPunches.length,
          status,
        },
      });

      backfilledDays++;
    }

    logger.info(
      { employeeId, pin: employee.pin, backfilledDays },
      "Completed attendance backfill for employee"
    );

    return backfilledDays;
  }
}
