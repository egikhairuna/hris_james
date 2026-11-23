"use server";

// Server Actions for Live Board
// Queries real-time counts, device health status, and recent taps with graceful fallback.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { requireSession } from "@/lib/auth-guard";

export interface LiveDeviceHealth {
  sn: string;
  name: string;
  status: string;
  isOnline: boolean;
  lastSeenAt: string | null;
  lastPunchTime: string | null;
  hasClockDrift: boolean;
}

export interface LiveTapItem {
  id: string;
  pin: string;
  employeeName: string;
  punchTime: string;
  timeFormatted: string;
  punchType: "MASUK" | "KELUAR";
  deviceSn: string;
  deviceName: string;
}

export interface LiveCounts {
  sudahMasuk: number;
  belumMasuk: number;
  terlambat: number;
  sudahPulang: number;
  belumTerjadwal: number;
}

export interface LiveBoardData {
  counts: LiveCounts;
  devices: LiveDeviceHealth[];
  recentTaps: LiveTapItem[];
  pendingCount: number;
  dateStr: string;
  error: string | null;
}

/**
 * Fetches all necessary live board data in parallel with comprehensive error resilience.
 */
export async function getLiveBoardData(targetDateStr?: string): Promise<LiveBoardData> {
  await connection();
  await requireSession();

  const fallbackData: LiveBoardData = {
    counts: {
      sudahMasuk: 0,
      belumMasuk: 0,
      terlambat: 0,
      sudahPulang: 0,
      belumTerjadwal: 0,
    },
    devices: [],
    recentTaps: [],
    pendingCount: 0,
    dateStr: targetDateStr || getBusinessDateStr(new Date(), "Asia/Jakarta"),
    error: null,
  };

  try {
    const timezone = "Asia/Jakarta";
    const dateStr = targetDateStr || getBusinessDateStr(new Date(), timezone);
    fallbackData.dateStr = dateStr;

    const startOfDayUtc = convertDeviceTimeToUtc(`${dateStr} 00:00:00`, timezone);
    const endOfDayUtc = convertDeviceTimeToUtc(`${dateStr} 23:59:59`, timezone);

    // Run parallel queries across devices, punches, employees, and assignments
    const [devices, pendingCount, recentPunches, dayPunches, activeEmployees, assignments] =
      await Promise.all([
        prisma.device.findMany({
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            sn: true,
            name: true,
            status: true,
            lastSeenAt: true,
          },
        }),
        prisma.employee.count({
          where: { status: "PENDING" },
        }),
        prisma.punch.findMany({
          take: 50,
          orderBy: { punchTime: "desc" },
          select: {
            id: true,
            pin: true,
            punchTime: true,
            device: { select: { sn: true, name: true } },
          },
        }),
        prisma.punch.findMany({
          where: {
            punchTime: {
              gte: startOfDayUtc,
              lte: endOfDayUtc,
            },
          },
          orderBy: { punchTime: "asc" },
          select: {
            id: true,
            pin: true,
            punchTime: true,
          },
        }),
        prisma.employee.findMany({
          where: { status: "ACTIVE" },
          select: {
            id: true,
            pin: true,
            name: true,
            pinAliases: {
              select: { pin: true },
            },
          },
        }),
        prisma.scheduleAssignment.findMany({
          where: {
            date: new Date(`${dateStr}T00:00:00.000Z`),
          },
          select: {
            employeeId: true,
            shiftId: true,
            specialCode: true,
          },
        }),
      ]);

    // Build PIN to Employee Name lookup
    const employeeMap = new Map<string, string>();
    const employeeIdToPin = new Map<string, string>();
    for (const emp of activeEmployees) {
      employeeMap.set(emp.pin, emp.name);
      employeeIdToPin.set(emp.id, emp.pin);
      for (const a of emp.pinAliases) {
        employeeMap.set(a.pin, emp.name);
      }
    }

    // Also fetch names for unknown PINs in recent punches if any
    const unknownPins = recentPunches
      .map((p) => p.pin)
      .filter((pin) => !employeeMap.has(pin));

    if (unknownPins.length > 0) {
      const uniqueUnknown = Array.from(new Set(unknownPins));
      const [extraEmps, extraAliases] = await Promise.all([
        prisma.employee.findMany({
          where: { pin: { in: uniqueUnknown } },
          select: { pin: true, name: true },
        }),
        prisma.employeePinAlias.findMany({
          where: { pin: { in: uniqueUnknown } },
          include: { employee: { select: { name: true } } },
        }),
      ]);
      for (const emp of extraEmps) {
        employeeMap.set(emp.pin, emp.name);
      }
      for (const alias of extraAliases) {
        if (alias.employee?.name) {
          employeeMap.set(alias.pin, alias.employee.name);
        }
      }
    }

    // 1. Process Device Health
    const now = Date.now();
    const deviceHealthList: LiveDeviceHealth[] = await Promise.all(
      devices.map(async (dev) => {
        const isOnline = dev.lastSeenAt
          ? now - dev.lastSeenAt.getTime() <= 5 * 60 * 1000
          : false;

        // Query device's latest punch
        const lastPunch = await prisma.punch.findFirst({
          where: { deviceId: dev.id },
          orderBy: { punchTime: "desc" },
          select: { punchTime: true },
        });

        // Check ingest errors for clock drift within last 24h
        const driftError = await prisma.ingestError.findFirst({
          where: {
            deviceId: dev.id,
            errorType: "CLOCK_DRIFT",
            occurredAt: { gte: new Date(now - 24 * 60 * 60 * 1000) },
          },
        });

        return {
          sn: dev.sn,
          name: dev.name,
          status: dev.status,
          isOnline,
          lastSeenAt: dev.lastSeenAt ? dev.lastSeenAt.toISOString() : null,
          lastPunchTime: lastPunch?.punchTime ? lastPunch.punchTime.toISOString() : null,
          hasClockDrift: Boolean(driftError),
        };
      })
    );

    // 2. Format Recent Taps
    const formattedRecentTaps: LiveTapItem[] = recentPunches.map((punch) => {
      const punchDate = new Date(punch.punchTime);
      const timeFormatter = new Intl.DateTimeFormat("id-ID", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });

      // Hour in Jakarta to classify Masuk vs Keluar
      const hourFormatter = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hour: "numeric",
        hour12: false,
      });
      const hourNum = parseInt(hourFormatter.format(punchDate), 10);
      const punchType = hourNum < 13 ? "MASUK" : "KELUAR";

      return {
        id: punch.id,
        pin: punch.pin,
        employeeName: employeeMap.get(punch.pin) || `Pegawai Baru (${punch.pin})`,
        punchTime: punch.punchTime.toISOString(),
        timeFormatted: timeFormatter.format(punchDate),
        punchType,
        deviceSn: punch.device.sn,
        deviceName: punch.device.name,
      };
    });

    // 3. Compute Live Counts for Today
    // Group target day's punches by PIN
    const punchesByPin = new Map<string, Date[]>();
    for (const p of dayPunches) {
      const list = punchesByPin.get(p.pin) || [];
      list.push(new Date(p.punchTime));
      punchesByPin.set(p.pin, list);
    }

    const assignmentByEmpId = new Map(assignments.map((a) => [a.employeeId, a]));

    let sudahMasuk = 0;
    let belumMasuk = 0;
    let terlambat = 0;
    let sudahPulang = 0;
    let belumTerjadwal = 0;

    for (const emp of activeEmployees) {
      const assignment = assignmentByEmpId.get(emp.id);
      const isOffOrLeave =
        assignment &&
        (assignment.specialCode === 25 ||
          assignment.specialCode === 26 ||
          assignment.shiftId === null);

      if (isOffOrLeave) {
        belumTerjadwal++;
        continue;
      }

      const empPunches = punchesByPin.get(emp.pin);
      if (!empPunches || empPunches.length === 0) {
        belumMasuk++;
      } else {
        sudahMasuk++;

        // First punch
        const firstPunch = empPunches[0];
        const timeParts = new Intl.DateTimeFormat("en-US", {
          timeZone: timezone,
          hour: "numeric",
          minute: "numeric",
          hour12: false,
        }).formatToParts(firstPunch);

        const h = parseInt(timeParts.find((p) => p.type === "hour")?.value || "0", 10);
        const m = parseInt(timeParts.find((p) => p.type === "minute")?.value || "0", 10);
        const firstPunchMinutes = h * 60 + m;

        // Shift 1 start is 09:00 = 540 minutes
        if (firstPunchMinutes > 540) {
          terlambat++;
        }

        // Sudah pulang if at least 2 punches or single punch >= 13:30 (810 minutes)
        if (empPunches.length >= 2) {
          sudahPulang++;
        } else {
          const loneMinutes = firstPunchMinutes;
          if (loneMinutes >= 810) {
            sudahPulang++;
          }
        }
      }
    }

    return {
      counts: {
        sudahMasuk,
        belumMasuk,
        terlambat,
        sudahPulang,
        belumTerjadwal,
      },
      devices: deviceHealthList,
      recentTaps: formattedRecentTaps,
      pendingCount,
      dateStr,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Error fetching live board data");
    return {
      ...fallbackData,
      error: "Gagal memuat data live board dari server.",
    };
  }
}
