"use server";

// Server Actions for Live Attendance Board
// Queries real-time counts, device health status, and recent taps with employee avatars,
// Nomor Induk, status chips, accurate KPIs from AttendanceDay, and date-based ledgering.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { getTimeInTimezone } from "@/server/attendance/engine";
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

export type LiveSegment =
  | "ALL"
  | "SUDAH_MASUK"
  | "BELUM_MASUK"
  | "TERLAMBAT"
  | "SUDAH_PULANG"
  | "BELUM_TERJADWAL";

export interface LiveTapItem {
  id: string;
  pin: string;
  employeeId?: string;
  employeeNo?: string | null;
  photoPath?: string | null;
  photoUpdatedAt?: string | null;
  employeeName: string;
  punchTime: string;
  timeFormatted: string;
  punchType: "MASUK" | "KELUAR";
  direction: "MASUK" | "KELUAR" | "AUTO";
  statusChip: {
    label: string;
    tone: "emerald" | "amber" | "blue" | "slate";
  };
  segments: LiveSegment[];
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

export interface LiveNotCheckedInEmployee {
  id: string;
  pin: string;
  employeeNo: string | null;
  name: string;
  departmentName: string;
  photoPath: string | null;
  photoUpdatedAt: string | null;
}

export interface LiveTidakMasukEmployee extends LiveNotCheckedInEmployee {
  statusLabel: string;
  statusTone: "purple" | "sky" | "slate";
}

export interface LiveBoardData {
  counts: LiveCounts;
  devices: LiveDeviceHealth[];
  recentTaps: LiveTapItem[];
  belumMasukEmployees: LiveNotCheckedInEmployee[];
  tidakMasukEmployees: LiveTidakMasukEmployee[];
  pendingCount: number;
  dateStr: string;
  isHistorical: boolean;
  error: string | null;
}

interface EmployeeLookup {
  id: string;
  pin: string;
  employeeNo: string | null;
  photoPath: string | null;
  photoUpdatedAt: string | null;
  name: string;
}

/**
 * Fetches all necessary live board data in parallel with comprehensive error resilience.
 */
export async function getLiveBoardData(targetDateStr?: string): Promise<LiveBoardData> {
  await connection();
  await requireSession();

  const timezone = "Asia/Jakarta";
  const todayWib = getBusinessDateStr(new Date(), timezone);
  const dateStr = targetDateStr && /^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)
    ? targetDateStr
    : todayWib;
  const isHistorical = dateStr !== todayWib;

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
    belumMasukEmployees: [],
    tidakMasukEmployees: [],
    pendingCount: 0,
    dateStr,
    isHistorical,
    error: null,
  };

  try {
    const businessDateUtc = new Date(`${dateStr}T00:00:00.000Z`);
    const startOfDayUtc = convertDeviceTimeToUtc(`${dateStr} 00:00:00`, timezone);
    const endOfDayUtc = convertDeviceTimeToUtc(`${dateStr} 23:59:59`, timezone);

    // Parallel queries
    const [
      devices,
      pendingCount,
      activeEmployees,
      attendanceDayRows,
      assignments,
      holidayRow,
      punchesForLedger,
    ] = await Promise.all([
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
      prisma.employee.findMany({
        where: { status: "ACTIVE", isAttendanceExempt: false },
        orderBy: [
          { joinedAt: { sort: "asc", nulls: "last" } },
          { employeeNo: "asc" },
          { name: "asc" },
        ],
        select: {
          id: true,
          pin: true,
          employeeNo: true,
          photoPath: true,
          photoUpdatedAt: true,
          name: true,
          department: {
            select: { name: true },
          },
          pinAliases: {
            select: { pin: true },
          },
        },
      }),
      prisma.attendanceDay.findMany({
        where: {
          date: businessDateUtc,
        },
        select: {
          employeeId: true,
          status: true,
          firstIn: true,
          lastOut: true,
          lateMin: true,
          earlyLeaveMin: true,
          flags: true,
        },
      }),
      prisma.scheduleAssignment.findMany({
        where: {
          date: businessDateUtc,
        },
        select: {
          employeeId: true,
          shiftId: true,
          specialCode: true,
        },
      }),
      prisma.holiday.findFirst({
        where: {
          date: businessDateUtc,
        },
        select: {
          id: true,
          name: true,
        },
      }),
      // Always scope punches strictly to the selected WIB calendar day
      prisma.punch.findMany({
        where: {
          punchTime: {
            gte: startOfDayUtc,
            lte: endOfDayUtc,
          },
        },
        take: 100,
        orderBy: { punchTime: "desc" },
        select: {
          id: true,
          pin: true,
          punchTime: true,
          device: { select: { sn: true, name: true } },
        },
      }),
    ]);

    // Build PIN to Employee lookup
    const pinToEmployee = new Map<string, EmployeeLookup>();
    const empIdToEmployee = new Map<string, EmployeeLookup>();

    for (const emp of activeEmployees) {
      const lookup: EmployeeLookup = {
        id: emp.id,
        pin: emp.pin,
        employeeNo: emp.employeeNo,
        photoPath: emp.photoPath,
        photoUpdatedAt: emp.photoUpdatedAt ? emp.photoUpdatedAt.toISOString() : null,
        name: emp.name,
      };
      pinToEmployee.set(emp.pin, lookup);
      empIdToEmployee.set(emp.id, lookup);
      for (const a of emp.pinAliases) {
        pinToEmployee.set(a.pin, lookup);
      }
    }

    // Lookup extra employees for any unknown PINs in the ledger
    const missingPins = punchesForLedger
      .map((p) => p.pin)
      .filter((pin) => !pinToEmployee.has(pin));

    if (missingPins.length > 0) {
      const uniqueMissing = Array.from(new Set(missingPins));
      const [extraEmps, extraAliases] = await Promise.all([
        prisma.employee.findMany({
          where: { pin: { in: uniqueMissing } },
          select: {
            id: true,
            pin: true,
            employeeNo: true,
            photoPath: true,
            photoUpdatedAt: true,
            name: true,
          },
        }),
        prisma.employeePinAlias.findMany({
          where: { pin: { in: uniqueMissing } },
          include: {
            employee: {
              select: {
                id: true,
                pin: true,
                employeeNo: true,
                photoPath: true,
                photoUpdatedAt: true,
                name: true,
              },
            },
          },
        }),
      ]);

      for (const e of extraEmps) {
        const lookup: EmployeeLookup = {
          id: e.id,
          pin: e.pin,
          employeeNo: e.employeeNo,
          photoPath: e.photoPath,
          photoUpdatedAt: e.photoUpdatedAt ? e.photoUpdatedAt.toISOString() : null,
          name: e.name,
        };
        pinToEmployee.set(e.pin, lookup);
      }

      for (const alias of extraAliases) {
        if (alias.employee) {
          const lookup: EmployeeLookup = {
            id: alias.employee.id,
            pin: alias.employee.pin,
            employeeNo: alias.employee.employeeNo,
            photoPath: alias.employee.photoPath,
            photoUpdatedAt: alias.employee.photoUpdatedAt
              ? alias.employee.photoUpdatedAt.toISOString()
              : null,
            name: alias.employee.name,
          };
          pinToEmployee.set(alias.pin, lookup);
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

        const [lastPunch, driftError] = await Promise.all([
          prisma.punch.findFirst({
            where: { deviceId: dev.id },
            orderBy: { punchTime: "desc" },
            select: { punchTime: true },
          }),
          prisma.ingestError.findFirst({
            where: {
              deviceId: dev.id,
              errorType: "CLOCK_DRIFT",
              occurredAt: { gte: new Date(now - 24 * 60 * 60 * 1000) },
            },
          }),
        ]);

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

    // 2. Map AttendanceDay rows by Employee ID
    const attendanceMap = new Map(attendanceDayRows.map((ad) => [ad.employeeId, ad]));
    const assignmentMap = new Map(assignments.map((a) => [a.employeeId, a]));

    // 3. Compute accurate Live Stats KPIs from AttendanceDay
    let sudahMasuk = 0;
    let belumMasuk = 0;
    let terlambat = 0;
    let sudahPulang = 0;
    let belumTerjadwal = 0;

    // Track employee segment membership, not-checked-in list, and tidak-masuk (Sakit/Izin/Libur) list
    const employeeSegmentsMap = new Map<string, Set<LiveSegment>>();
    const effectiveLateMap = new Map<string, number>();
    const belumMasukEmployees: LiveNotCheckedInEmployee[] = [];
    const tidakMasukEmployees: LiveTidakMasukEmployee[] = [];

    for (const emp of activeEmployees) {
      const segs = new Set<LiveSegment>(["ALL"]);
      const att = attendanceMap.get(emp.id);
      const assignment = assignmentMap.get(emp.id);

      const isOffOrLeave =
        !att?.firstIn &&
        ((assignment &&
          (assignment.specialCode === 25 ||
            assignment.specialCode === 26 ||
            assignment.shiftId === null)) ||
          Boolean(holidayRow) ||
          att?.status === "HOLIDAY" ||
          att?.status === "LEAVE");

      if (isOffOrLeave) {
        belumTerjadwal++;
        segs.add("BELUM_TERJADWAL");

        const flags = (att?.flags as string[] | null) || [];
        let statusLabel = holidayRow ? `Libur (${holidayRow.name})` : "Libur";
        let statusTone: "purple" | "sky" | "slate" = "slate";
        if (flags.includes("SAKIT")) {
          statusLabel = "Sakit";
          statusTone = "purple";
        } else if (flags.includes("IZIN")) {
          statusLabel = "Izin";
          statusTone = "sky";
        } else if (flags.includes("LIBUR")) {
          statusLabel = "Libur";
          statusTone = "slate";
        } else if (att?.status === "LEAVE") {
          statusLabel = "Izin / Cuti";
          statusTone = "sky";
        }

        tidakMasukEmployees.push({
          id: emp.id,
          pin: emp.pin,
          employeeNo: emp.employeeNo,
          name: emp.name,
          departmentName: emp.department?.name || "JAMES BOOGIE",
          photoPath: emp.photoPath,
          photoUpdatedAt: emp.photoUpdatedAt ? emp.photoUpdatedAt.toISOString() : null,
          statusLabel,
          statusTone,
        });
      } else if (att) {
        const isPresentOrLogged =
          Boolean(att.firstIn) ||
          att.status === "PRESENT" ||
          att.status === "LATE" ||
          att.status === "EARLY_LEAVE" ||
          att.status === "INCOMPLETE" ||
          att.status === "LATE_AND_EARLY";

        if (isPresentOrLogged) {
          sudahMasuk++;
          segs.add("SUDAH_MASUK");

          // Enforce strict > 13:00 (780 min) late rule live even for earlier rows in DB
          let effectiveLateMin = att.lateMin;
          if (att.firstIn) {
            const inInfo = getTimeInTimezone(att.firstIn, timezone);
            if (inInfo.minutes > 780) {
              effectiveLateMin = Math.max(effectiveLateMin, inInfo.minutes - 780);
            }
          }
          effectiveLateMap.set(emp.id, effectiveLateMin);

          if (effectiveLateMin > 0 || att.status === "LATE" || att.status === "LATE_AND_EARLY") {
            terlambat++;
            segs.add("TERLAMBAT");
          }

          if (Boolean(att.lastOut) || att.status === "EARLY_LEAVE") {
            sudahPulang++;
            segs.add("SUDAH_PULANG");
          }
        } else {
          belumMasuk++;
          segs.add("BELUM_MASUK");
          belumMasukEmployees.push({
            id: emp.id,
            pin: emp.pin,
            employeeNo: emp.employeeNo,
            name: emp.name,
            departmentName: emp.department?.name || "JAMES BOOGIE",
            photoPath: emp.photoPath,
            photoUpdatedAt: emp.photoUpdatedAt ? emp.photoUpdatedAt.toISOString() : null,
          });
        }
      } else {
        belumMasuk++;
        segs.add("BELUM_MASUK");
        belumMasukEmployees.push({
          id: emp.id,
          pin: emp.pin,
          employeeNo: emp.employeeNo,
          name: emp.name,
          departmentName: emp.department?.name || "JAMES BOOGIE",
          photoPath: emp.photoPath,
          photoUpdatedAt: emp.photoUpdatedAt ? emp.photoUpdatedAt.toISOString() : null,
        });
      }

      employeeSegmentsMap.set(emp.id, segs);
      employeeSegmentsMap.set(emp.pin, segs);
    }

    // 4. Format Tap Ledger Items (HH.MM only, without seconds)
    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const hourFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false,
    });

    const formattedRecentTaps: LiveTapItem[] = punchesForLedger.map((punch) => {
      const punchDate = new Date(punch.punchTime);
      const emp = pinToEmployee.get(punch.pin);
      const att = emp ? attendanceMap.get(emp.id) : undefined;
      const hourNum = parseInt(hourFormatter.format(punchDate), 10);

      // Determine MASUK vs KELUAR from AttendanceDay firstIn/lastOut before falling back to hour
      let punchType: "MASUK" | "KELUAR" = hourNum <= 14 ? "MASUK" : "KELUAR";
      if (att) {
        const isFirstIn =
          Boolean(att.firstIn) &&
          Math.abs(punchDate.getTime() - att.firstIn!.getTime()) <= 60_000;
        const isLastOut =
          Boolean(att.lastOut) &&
          Math.abs(punchDate.getTime() - att.lastOut!.getTime()) <= 60_000;

        if (isLastOut && !isFirstIn) {
          punchType = "KELUAR";
        } else if (isFirstIn) {
          punchType = "MASUK";
        } else if (att.firstIn && punchDate.getTime() > att.firstIn.getTime()) {
          punchType = "KELUAR";
        }
      }

      // Determine status chip
      let statusChip: LiveTapItem["statusChip"] = {
        label: punchType === "MASUK" ? "Masuk" : "Pulang",
        tone: punchType === "MASUK" ? "emerald" : "blue",
      };

      const effectiveLateMin = emp ? (effectiveLateMap.get(emp.id) ?? att?.lateMin ?? 0) : 0;

      if (att) {
        if (punchType === "KELUAR") {
          statusChip = {
            label: "Pulang",
            tone: "blue",
          };
        } else if (effectiveLateMin > 0) {
          statusChip = {
            label: `Terlambat ${effectiveLateMin} mnt`,
            tone: "amber",
          };
        } else if (att.status === "PRESENT") {
          statusChip = {
            label: "Tepat Waktu",
            tone: "emerald",
          };
        }
      }

      const defaultSegs: LiveSegment[] = ["ALL"];
      const segs: LiveSegment[] = emp
        ? Array.from(employeeSegmentsMap.get(emp.id) || defaultSegs)
        : defaultSegs;

      return {
        id: punch.id,
        pin: punch.pin,
        employeeId: emp?.id,
        employeeNo: emp?.employeeNo,
        photoPath: emp?.photoPath,
        photoUpdatedAt: emp?.photoUpdatedAt,
        employeeName: emp?.name || `PIN ${punch.pin}`,
        punchTime: punch.punchTime.toISOString(),
        timeFormatted: timeFormatter.format(punchDate),
        punchType,
        direction: punchType,
        statusChip,
        segments: segs,
        deviceSn: punch.device.sn,
        deviceName: punch.device.name,
      };
    });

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
      belumMasukEmployees,
      tidakMasukEmployees,
      pendingCount,
      dateStr,
      isHistorical,
      error: null,
    };
  } catch (err) {
    logger.error({ err, dateStr }, "Error fetching live board data");
    return {
      ...fallbackData,
      error: "Gagal memuat data live board dari server.",
    };
  }
}
