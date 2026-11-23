"use server";

// Server Actions for Attendance Records and Manual Adjustments
// Manages per employee-day records, raw punches inspection, and audited manual adjustments.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { AttendanceStatus, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession, requireRole } from "@/lib/auth-guard";

export interface AttendanceRecordItem {
  id: string;
  employeeId: string;
  pin: string;
  employeeName: string;
  departmentName: string;
  dateStr: string;
  firstIn: string | null;
  lastOut: string | null;
  lateMin: number;
  earlyLeaveMin: number;
  absentMin: number;
  workedMin: number;
  status: AttendanceStatus;
  flags: string[];
  rawPunchCount: number;
}

export interface AttendanceRecordsResult {
  records: AttendanceRecordItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  date: string;
  departments: { id: string; name: string }[];
  error: string | null;
}

export interface RawPunchItem {
  id: string;
  punchTimeFormatted: string;
  deviceName: string;
  deviceSn: string;
  rawStatus: number | null;
  rawVerify: number | null;
  verifyMethod: string;
}

/**
 * Fetches attendance records for a given date with department/status filtering and search.
 */
export async function getAttendanceRecordsData(params?: {
  date?: string;
  departmentId?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<AttendanceRecordsResult> {
  await connection();
  await requireSession();

  const timezone = "Asia/Jakarta";
  const dateStr = params?.date || "2026-09-01";
  const page = Math.max(1, params?.page || 1);
  const pageSize = Math.min(50, Math.max(5, params?.pageSize || 20));
  const skip = (page - 1) * pageSize;

  const fallback: AttendanceRecordsResult = {
    records: [],
    total: 0,
    page,
    pageSize,
    totalPages: 0,
    date: dateStr,
    departments: [],
    error: null,
  };

  try {
    const targetDateObj = new Date(`${dateStr}T00:00:00.000Z`);

    const where: any = {
      date: targetDateObj,
    };

    if (params?.status && params.status !== "ALL") {
      where.status = params.status as AttendanceStatus;
    }

    if (params?.departmentId && params.departmentId !== "ALL") {
      where.employee = {
        ...where.employee,
        departmentId: params.departmentId,
      };
    }

    if (params?.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.employee = {
        ...where.employee,
        OR: [
          { pin: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { employeeNo: { contains: q, mode: "insensitive" } },
        ],
      };
    }

    const [total, records, departments] = await Promise.all([
      prisma.attendanceDay.count({ where }),
      prisma.attendanceDay.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ employee: { pin: "asc" } }],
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
    ]);

    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const formattedRecords: AttendanceRecordItem[] = records.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      pin: r.employee.pin,
      employeeName: r.employee.name,
      departmentName: r.employee.department?.name || "JAMES BOOGIE",
      dateStr,
      firstIn: r.firstIn ? timeFormatter.format(r.firstIn) : null,
      lastOut: r.lastOut ? timeFormatter.format(r.lastOut) : null,
      lateMin: r.lateMin,
      earlyLeaveMin: r.earlyLeaveMin,
      absentMin: r.absentMin,
      workedMin: r.workedMin,
      status: r.status,
      flags: (r.flags as string[]) || [],
      rawPunchCount: r.rawPunchCount,
    }));

    return {
      records: formattedRecords,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      date: dateStr,
      departments,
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

    const formatted: RawPunchItem[] = punches.map((p) => {
      let verifyMethod = "Sidik Jari (FP)";
      if (p.rawVerify === 2) verifyMethod = "Password (PW)";
      else if (p.rawVerify === 15) verifyMethod = "Wajah (FACE)";
      else if (p.rawVerify === 0) verifyMethod = "Default";

      return {
        id: p.id,
        punchTimeFormatted: timeFormatter.format(p.punchTime),
        deviceName: p.device.name,
        deviceSn: p.device.sn,
        rawStatus: p.rawStatus,
        rawVerify: p.rawVerify,
        verifyMethod,
      };
    });

    return { punches: formatted, error: null };
  } catch (err) {
    logger.error({ err, pin, dateStr }, "Failed to fetch raw punches");
    return { punches: [], error: "Gagal memuat log tap mentah." };
  }
}

/**
 * Performs an audited manual adjustment with mandatory reason and writes to AuditLog.
 */
export async function createManualAdjustment(params: {
  attendanceDayId: string;
  employeeId: string;
  dateStr: string;
  field: "firstIn" | "lastOut" | "status";
  newValue: string;
  reason: string;
}): Promise<{ success: boolean; error: string | null }> {
  await connection();
  const session = await requireRole(UserRole.ADMIN, UserRole.HR);

  const reason = params.reason.trim();
  if (reason.length < 5) {
    return {
      success: false,
      error: "Alasan penyesuaian wajib diisi minimal 5 karakter untuk catatan audit.",
    };
  }

  try {
    const currentRecord = await prisma.attendanceDay.findUnique({
      where: { id: params.attendanceDayId },
    });

    if (!currentRecord) {
      return { success: false, error: "Rekaman kehadiran tidak ditemukan." };
    }

    let oldValue: string | null = null;
    const updateData: any = {};
    const flags: string[] = Array.isArray(currentRecord.flags)
      ? (currentRecord.flags as string[])
      : [];

    if (!flags.includes("MANUAL_ADJUSTED")) {
      flags.push("MANUAL_ADJUSTED");
    }
    updateData.flags = flags;

    const timezone = "Asia/Jakarta";

    if (params.field === "status") {
      oldValue = currentRecord.status;
      updateData.status = params.newValue as AttendanceStatus;
    } else if (params.field === "firstIn") {
      oldValue = currentRecord.firstIn ? currentRecord.firstIn.toISOString() : null;
      if (params.newValue) {
        const parsedUtc = convertDeviceTimeToUtc(
          `${params.dateStr} ${params.newValue}:00`,
          timezone
        );
        updateData.firstIn = parsedUtc;

        // Recompute late minutes relative to 09:00 (540 min)
        const [h, m] = params.newValue.split(":").map(Number);
        const punchMin = h * 60 + m;
        updateData.lateMin = Math.max(0, punchMin - 540);
      } else {
        updateData.firstIn = null;
        updateData.lateMin = 0;
      }
    } else if (params.field === "lastOut") {
      oldValue = currentRecord.lastOut ? currentRecord.lastOut.toISOString() : null;
      if (params.newValue) {
        const parsedUtc = convertDeviceTimeToUtc(
          `${params.dateStr} ${params.newValue}:00`,
          timezone
        );
        updateData.lastOut = parsedUtc;

        // Recompute early leave relative to 18:00 (1080 min)
        const [h, m] = params.newValue.split(":").map(Number);
        const punchMin = h * 60 + m;
        updateData.earlyLeaveMin = Math.max(0, 1080 - punchMin);
      } else {
        updateData.lastOut = null;
        updateData.earlyLeaveMin = 0;
      }
    }

    // Update AttendanceDay
    await prisma.attendanceDay.update({
      where: { id: params.attendanceDayId },
      data: updateData,
    });

    // Create Adjustment entry
    await prisma.adjustment.create({
      data: {
        employeeId: params.employeeId,
        date: new Date(`${params.dateStr}T00:00:00.000Z`),
        field: params.field,
        oldValue: oldValue ? String(oldValue) : null,
        newValue: params.newValue,
        reason,
        createdById: session.user.id,
      },
    });

    // Create AuditLog entry
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "MANUAL_ADJUSTMENT",
        entityType: "AttendanceDay",
        entityId: params.attendanceDayId,
        details: {
          employeeId: params.employeeId,
          dateStr: params.dateStr,
          field: params.field,
          oldValue,
          newValue: params.newValue,
          reason,
        },
      },
    });

    revalidatePath("/attendance");
    revalidatePath(`/employees/${params.employeeId}`);

    return { success: true, error: null };
  } catch (err) {
    logger.error({ err, params }, "Failed to apply manual adjustment");
    return { success: false, error: "Gagal menyimpan penyesuaian manual." };
  }
}
