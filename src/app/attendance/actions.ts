"use server";

// Server Actions for Attendance Records, Raw Punches Inspection, and Manual Adjustments
// Supports date range (from/to), preset ranges, accurate recomputation via computeAttendanceDay,
// adjustment reason categories, and full audit trail for /attendance.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { AttendanceStatus, Prisma, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession, requireRole, getCurrentSession } from "@/lib/auth-guard";

export interface AttendanceAdjustmentAudit {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string;
  category: string | null;
  reason: string;
  adjustedByName: string;
  createdAt: string;
}

export interface AttendanceRecordItem {
  id: string;
  employeeId: string;
  pin: string;
  employeeNo: string | null;
  photoPath: string | null;
  photoUpdatedAt: string | null;
  employeeName: string;
  departmentName: string;
  dateStr: string;
  shiftName: string;
  shiftCode: string;
  firstIn: string | null;
  lastOut: string | null;
  lateMin: number;
  earlyLeaveMin: number;
  absentMin: number;
  workedMin: number;
  realWorkFormatted: string;
  status: AttendanceStatus;
  flags: string[];
  isManualAdjusted: boolean;
  latestAdjustment?: AttendanceAdjustmentAudit | null;
  rawPunchCount: number;
}

export interface AttendanceRecordsResult {
  records: AttendanceRecordItem[];
  adjustments: AttendanceAdjustmentAudit[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  from: string;
  to: string;
  departments: { id: string; name: string }[];
  shifts: { id: string; code: number; name: string; startTime: string; endTime: string }[];
  userRole: UserRole;
  error: string | null;
}

export interface RawPunchItem {
  id: string;
  punchTimeFormatted: string;
  deviceName: string;
  deviceSn: string;
  direction: "MASUK" | "KELUAR" | "AUTO";
  rawStatus: number | null;
  rawVerify: number | null;
  verifyMethod: string;
  rawState: string;
}

export interface CreateAdjustmentInput {
  attendanceDayId: string;
  employeeId: string;
  dateStr: string;
  firstIn?: string | null;  // "HH:mm"
  lastOut?: string | null;  // "HH:mm"
  statusOverride?: AttendanceStatus | null;
  shiftId?: string | null;
  field?: string;
  newValue?: string;
  category?: string;
  reason: string;
}

/**
 * Fetches attendance records for a date range (from/to) with department/status filtering and search.
 * Defaults to current month in WIB (1st of current month to today).
 */
export async function getAttendanceRecordsData(params?: {
  from?: string;
  to?: string;
  date?: string; // backwards compatibility
  departmentId?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<AttendanceRecordsResult> {
  await connection();
  const session = await requireSession();

  const timezone = "Asia/Jakarta";
  const nowWib = getBusinessDateStr(new Date(), timezone);
  const currentMonthStart = `${nowWib.slice(0, 7)}-01`;

  let from = params?.from || params?.date || currentMonthStart;
  let to = params?.to || params?.date || nowWib;

  // Validate YYYY-MM-DD
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) from = currentMonthStart;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) to = nowWib;

  // Ensure from <= to
  if (from > to) {
    const tmp = from;
    from = to;
    to = tmp;
  }

  const page = Math.max(1, params?.page || 1);
  const pageSize = Math.min(50, Math.max(5, params?.pageSize || 20));
  const skip = (page - 1) * pageSize;

  const fallback: AttendanceRecordsResult = {
    records: [],
    adjustments: [],
    total: 0,
    page,
    pageSize,
    totalPages: 0,
    from,
    to,
    departments: [],
    shifts: [],
    userRole: session.user.role,
    error: null,
  };

  try {
    const fromDateObj = new Date(`${from}T00:00:00.000Z`);
    const toDateObj = new Date(`${to}T23:59:59.999Z`);

    const employeeWhere: Prisma.EmployeeWhereInput = {};
    const where: Prisma.AttendanceDayWhereInput = {
      date: {
        gte: fromDateObj,
        lte: toDateObj,
      },
    };

    if (params?.status && params.status !== "ALL") {
      where.status = params.status as AttendanceStatus;
    }

    if (params?.departmentId && params.departmentId !== "ALL") {
      employeeWhere.departmentId = params.departmentId;
      where.employee = employeeWhere;
    }

    if (params?.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      employeeWhere.OR = [
        { pin: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
        { employeeNo: { contains: q, mode: "insensitive" } },
      ];
      where.employee = employeeWhere;
    }

    const [total, records, departments, shifts, rawAdjustments] = await Promise.all([
      prisma.attendanceDay.count({ where }),
      prisma.attendanceDay.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ date: "desc" }, { employee: { pin: "asc" } }],
        include: {
          employee: {
            include: { department: true },
          },
        },
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.shift.findMany({
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          startTime: true,
          endTime: true,
        },
      }),
      prisma.adjustment.findMany({
        where: {
          date: {
            gte: fromDateObj,
            lte: toDateObj,
          },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          createdBy: { select: { name: true } },
          employee: { select: { name: true, pin: true } },
        },
      }),
    ]);

    // Map adjustments by employeeId and dateStr for quick lookup
    const adjustmentMap = new Map<string, AttendanceAdjustmentAudit>();
    for (const adj of rawAdjustments) {
      const dStr = adj.date.toISOString().slice(0, 10);
      const key = `${adj.employeeId}_${dStr}`;
      if (!adjustmentMap.has(key)) {
        adjustmentMap.set(key, {
          id: adj.id,
          field: adj.field,
          oldValue: adj.oldValue,
          newValue: adj.newValue,
          category: adj.category,
          reason: adj.reason,
          adjustedByName: adj.createdBy.name || "Administrator",
          createdAt: adj.createdAt.toISOString(),
        });
      }
    }

    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const formattedRecords: AttendanceRecordItem[] = records.map((r) => {
      const recDateStr = r.date.toISOString().slice(0, 10);
      const flags = Array.isArray(r.flags) ? (r.flags as string[]) : [];
      const isManualAdjusted = flags.includes("MANUAL_ADJUSTED");
      const latestAdjustment = adjustmentMap.get(`${r.employeeId}_${recDateStr}`);

      let shiftName = "Shift 1 (09:00 - 18:00)";
      let shiftCode = "1";
      if (r.shiftSnapshot && typeof r.shiftSnapshot === "object") {
        const snap = r.shiftSnapshot as { name?: string; code?: string | number };
        shiftName = snap.name || shiftName;
        shiftCode = String(snap.code || "1");
      }

      return {
        id: r.id,
        employeeId: r.employeeId,
        pin: r.employee.pin,
        employeeNo: r.employee.employeeNo,
        photoPath: r.employee.photoPath,
        photoUpdatedAt: r.employee.photoUpdatedAt
          ? r.employee.photoUpdatedAt.toISOString()
          : null,
        employeeName: r.employee.name,
        departmentName: r.employee.department?.name || "JAMES BOOGIE",
        dateStr: recDateStr,
        shiftName,
        shiftCode,
        firstIn: r.firstIn ? timeFormatter.format(r.firstIn) : null,
        lastOut: r.lastOut ? timeFormatter.format(r.lastOut) : null,
        lateMin: r.lateMin,
        earlyLeaveMin: r.earlyLeaveMin,
        absentMin: r.absentMin,
        workedMin: r.workedMin,
        realWorkFormatted: formatMinutesToDuration(r.workedMin),
        status: r.status,
        flags,
        isManualAdjusted,
        latestAdjustment: latestAdjustment || null,
        rawPunchCount: r.rawPunchCount,
      };
    });

    const formattedAdjustments: AttendanceAdjustmentAudit[] = rawAdjustments.map((adj) => ({
      id: adj.id,
      field: adj.field,
      oldValue: adj.oldValue,
      newValue: adj.newValue,
      category: adj.category,
      reason: adj.reason,
      adjustedByName: adj.createdBy.name || "Administrator",
      createdAt: adj.createdAt.toISOString(),
    }));

    return {
      records: formattedRecords,
      adjustments: formattedAdjustments,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      from,
      to,
      departments,
      shifts,
      userRole: session.user.role,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch attendance records");
    return {
      ...fallback,
      error: "Gagal memuat rekaman kehadiran.",
    };
  }
}

/**
 * Fetches all physical raw punches recorded for an employee on a given date.
 */
export async function getRawPunchesForDay(
  pin: string,
  dateStr: string
): Promise<{ punches: RawPunchItem[]; error: string | null }> {
  await connection();
  await requireSession();

  const timezone = "Asia/Jakarta";
  try {
    const startUtc = convertDeviceTimeToUtc(`${dateStr} 00:00:00`, timezone);
    const endUtc = convertDeviceTimeToUtc(`${dateStr} 23:59:59`, timezone);

    const emp = await prisma.employee.findFirst({
      where: {
        OR: [
          { pin },
          { pinAliases: { some: { pin } } },
        ],
      },
      include: { pinAliases: true },
    });
    const allPins = emp ? [emp.pin, ...emp.pinAliases.map((a) => a.pin)] : [pin];

    const punches = await prisma.punch.findMany({
      where: {
        pin: { in: allPins },
        punchTime: {
          gte: startUtc,
          lte: endUtc,
        },
      },
      orderBy: { punchTime: "asc" },
      include: {
        device: { select: { name: true, sn: true } },
      },
    });

    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });

    const hourFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false,
    });

    const formatted: RawPunchItem[] = punches.map((p) => {
      let verifyMethod = "Sidik Jari (FP)";
      if (p.rawVerify === 2) verifyMethod = "Password (PW)";
      else if (p.rawVerify === 15) verifyMethod = "Wajah (FACE)";
      else if (p.rawVerify === 0) verifyMethod = "Default";

      const hourNum = parseInt(hourFormatter.format(p.punchTime), 10);
      const direction: "MASUK" | "KELUAR" = hourNum < 13 ? "MASUK" : "KELUAR";

      return {
        id: p.id,
        punchTimeFormatted: timeFormatter.format(p.punchTime),
        deviceName: p.device.name,
        deviceSn: p.device.sn,
        direction,
        rawStatus: p.rawStatus,
        rawVerify: p.rawVerify,
        verifyMethod,
        rawState: p.rawLine || `Status: ${p.rawStatus ?? 0}, Verify: ${p.rawVerify ?? 1}`,
      };
    });

    return { punches: formatted, error: null };
  } catch (err) {
    logger.error({ err, pin, dateStr }, "Failed to fetch raw punches");
    return { punches: [], error: "Gagal memuat log tap mentah." };
  }
}

/**
 * Performs an audited manual adjustment with mandatory reason (min 10 chars)
 * and reason category dropdown, recomputing late, early leave, worked minutes, and status.
 */
export async function createManualAdjustment(
  params: CreateAdjustmentInput
): Promise<{ success: boolean; error: string | null }> {
  await connection();
  const session = await requireRole(UserRole.ADMIN, UserRole.HR);

  const reason = params.reason ? params.reason.trim() : "";
  if (reason.length < 10) {
    return {
      success: false,
      error: "Alasan penyesuaian wajib diisi minimal 10 karakter untuk catatan audit.",
    };
  }

  const category = params.category ? params.category.trim() : "Lainnya";

  try {
    const currentRecord = await prisma.attendanceDay.findUnique({
      where: { id: params.attendanceDayId },
      include: {
        employee: {
          include: { pinAliases: true },
        },
      },
    });

    if (!currentRecord) {
      return { success: false, error: "Rekaman kehadiran tidak ditemukan." };
    }

    const timezone = "Asia/Jakarta";

    // Support legacy field & newValue inputs
    let effectiveFirstIn = params.firstIn;
    let effectiveLastOut = params.lastOut;
    let effectiveStatusOverride = params.statusOverride;

    if (params.field === "firstIn" && params.newValue) {
      effectiveFirstIn = params.newValue;
    } else if (params.field === "lastOut" && params.newValue) {
      effectiveLastOut = params.newValue;
    } else if (params.field === "status" && params.newValue) {
      effectiveStatusOverride = params.newValue as AttendanceStatus;
    }

    // Determine target shift
    let targetShift: ShiftConfig = {
      code: "1",
      name: "Shift 1",
      startTime: "09:00",
      endTime: "18:00",
      workMinutes: 540,
      graceMinutes: 0,
      breakMinutes: 0,
      crossesMidnight: false,
    };

    if (params.shiftId) {
      const shiftDb = await prisma.shift.findUnique({
        where: { id: params.shiftId },
      });
      if (shiftDb) {
        targetShift = {
          code: String(shiftDb.code),
          name: shiftDb.name,
          startTime: shiftDb.startTime,
          endTime: shiftDb.endTime,
          workMinutes: shiftDb.workMinutes,
          graceMinutes: shiftDb.graceMinutes,
          breakMinutes: shiftDb.breakDeductionMin,
          crossesMidnight: shiftDb.crossesMidnight,
        };
      }
    }

    // Determine new firstIn and lastOut
    let newFirstIn: Date | null = currentRecord.firstIn;
    let newLastOut: Date | null = currentRecord.lastOut;

    if (effectiveFirstIn !== undefined) {
      if (effectiveFirstIn && effectiveFirstIn.trim() !== "") {
        newFirstIn = convertDeviceTimeToUtc(
          `${params.dateStr} ${effectiveFirstIn.trim()}:00`,
          timezone
        );
      } else {
        newFirstIn = null;
      }
    }

    if (effectiveLastOut !== undefined) {
      if (effectiveLastOut && effectiveLastOut.trim() !== "") {
        newLastOut = convertDeviceTimeToUtc(
          `${params.dateStr} ${effectiveLastOut.trim()}:00`,
          timezone
        );
      } else {
        newLastOut = null;
      }
    }

    // Synthesize punches for pure engine calculation
    const punchesToCompute: Date[] = [];
    if (newFirstIn) punchesToCompute.push(newFirstIn);
    if (newLastOut && (!newFirstIn || newLastOut.getTime() !== newFirstIn.getTime())) {
      punchesToCompute.push(newLastOut);
    }
    punchesToCompute.sort((a, b) => a.getTime() - b.getTime());

    // Recompute via pure computeAttendanceDay engine
    const computed = computeAttendanceDay({
      employeeId: params.employeeId,
      dateStr: params.dateStr,
      punches: punchesToCompute,
      shift: targetShift,
      scheduleCode: targetShift.code,
      settings: { appTimezone: timezone },
    });

    const finalStatus: AttendanceStatus = params.statusOverride || computed.status;

    const flags: string[] = Array.isArray(currentRecord.flags)
      ? (currentRecord.flags as string[])
      : [];
    if (!flags.includes("MANUAL_ADJUSTED")) {
      flags.push("MANUAL_ADJUSTED");
    }

    // Update AttendanceDay with fully recomputed numbers
    await prisma.attendanceDay.update({
      where: { id: params.attendanceDayId },
      data: {
        firstIn: newFirstIn,
        lastOut: newLastOut,
        lateMin: computed.lateMin,
        earlyLeaveMin: computed.earlyLeaveMin,
        absentMin: computed.absentMin,
        workedMin: computed.workedMin,
        overtimeMin: computed.overtimeMin,
        status: finalStatus,
        flags,
        shiftSnapshot: targetShift as unknown as Prisma.InputJsonValue,
      },
    });

    // Record Adjustment
    const oldValueSummary = `firstIn: ${currentRecord.firstIn?.toISOString() || "-"}, lastOut: ${currentRecord.lastOut?.toISOString() || "-"}, status: ${currentRecord.status}`;
    const newValueSummary = `firstIn: ${newFirstIn?.toISOString() || "-"}, lastOut: ${newLastOut?.toISOString() || "-"}, status: ${finalStatus}, shift: ${targetShift.name}`;

    await prisma.adjustment.create({
      data: {
        employeeId: params.employeeId,
        date: new Date(`${params.dateStr}T00:00:00.000Z`),
        field: "manualAdjustment",
        oldValue: oldValueSummary,
        newValue: newValueSummary,
        category,
        reason,
        createdById: session.user.id,
      },
    });

    // Record AuditLog
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "MANUAL_ADJUSTMENT",
        entityType: "AttendanceDay",
        entityId: params.attendanceDayId,
        details: {
          employeeId: params.employeeId,
          pin: currentRecord.employee.pin,
          dateStr: params.dateStr,
          category,
          reason,
          recomputed: {
            workedMin: computed.workedMin,
            lateMin: computed.lateMin,
            earlyLeaveMin: computed.earlyLeaveMin,
            status: finalStatus,
          },
        },
      },
    });

    revalidatePath("/attendance");
    revalidatePath(`/employees/${params.employeeId}`);

    return { success: true, error: null };
  } catch (err: unknown) {
    logger.error({ err, params }, "Failed to apply manual adjustment");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan penyesuaian manual.",
    };
  }
}
