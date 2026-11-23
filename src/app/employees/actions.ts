"use server";

// Server Actions for Employee Directory and Employee Detail View
// Supports search, department filter, status filter, pagination, and monthly calendar attendance.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { EmployeeStatus } from "@prisma/client";
import { requireSession } from "@/lib/auth-guard";

export interface EmployeeListItem {
  id: string;
  pin: string;
  employeeNo: string | null;
  photoPath: string | null;
  photoUpdatedAt: string | null;
  name: string;
  departmentName: string;
  departmentId: string | null;
  status: EmployeeStatus;
  joinedAt: string | null;
  punchCount: number;
}

export interface EmployeesDataResult {
  employees: EmployeeListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  departments: { id: string; name: string }[];
  error: string | null;
}

export interface CalendarDayItem {
  day: number;
  dateStr: string;
  dayName: string;
  scheduleCode: string;
  shiftName: string;
  status: string;
  firstIn: string | null;
  lastOut: string | null;
  lateMin: number;
  earlyLeaveMin: number;
  workedMin: number;
  flags: string[];
}

export interface EmployeeAdjustmentItem {
  id: string;
  dateStr: string;
  field: string;
  oldValue: string | null;
  newValue: string;
  reason: string;
  createdByName: string;
  createdAt: string;
}

export interface EmployeeDetailResult {
  employee: {
    id: string;
    pin: string;
    employeeNo: string | null;
    photoPath: string | null;
    photoUpdatedAt: string | null;
    name: string;
    departmentName: string;
    status: EmployeeStatus;
    joinedAt: string | null;
    notes: string | null;
    pinAliases?: string[];
  } | null;
  year: number;
  month: number;
  daysInMonth: number;
  calendarDays: CalendarDayItem[];
  adjustments: EmployeeAdjustmentItem[];
  error: string | null;
}

/**
 * Fetches paginated employee list with search and filters.
 */
export async function getEmployeesData(params?: {
  search?: string;
  departmentId?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<EmployeesDataResult> {
  await connection();
  await requireSession();

  const page = Math.max(1, params?.page || 1);
  const pageSize = Math.min(50, Math.max(5, params?.pageSize || 15));
  const skip = (page - 1) * pageSize;

  const fallback: EmployeesDataResult = {
    employees: [],
    total: 0,
    page,
    pageSize,
    totalPages: 0,
    departments: [],
    error: null,
  };

  try {
    const where: any = {};

    if (params?.status && params.status !== "ALL") {
      where.status = params.status as EmployeeStatus;
    }

    if (params?.departmentId && params.departmentId !== "ALL") {
      where.departmentId = params.departmentId;
    }

    if (params?.search && params.search.trim().length > 0) {
      const q = params.search.trim();
      where.OR = [
        { pin: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
        { employeeNo: { contains: q, mode: "insensitive" } },
      ];
    }

    const [total, emps, departments] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ status: "asc" }, { pin: "asc" }],
        include: {
          department: true,
          pinAliases: true,
          _count: {
            select: { attendanceDays: true },
          },
        },
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);

    const allPins = emps.flatMap((e) => [e.pin, ...e.pinAliases.map((a) => a.pin)]);
    const punchCounts = await prisma.punch.groupBy({
      by: ["pin"],
      where: { pin: { in: allPins } },
      _count: { _all: true },
    });
    const punchMap = new Map(punchCounts.map((pc) => [pc.pin, pc._count._all]));

    const totalPages = Math.ceil(total / pageSize);

    const employees: EmployeeListItem[] = emps.map((e) => {
      const pinsForEmp = [e.pin, ...e.pinAliases.map((a) => a.pin)];
      const totalPunches = pinsForEmp.reduce((sum, p) => sum + (punchMap.get(p) || 0), 0);
      return {
        id: e.id,
        pin: e.pin,
        employeeNo: e.employeeNo,
        photoPath: e.photoPath,
        photoUpdatedAt: e.photoUpdatedAt ? e.photoUpdatedAt.toISOString() : null,
        name: e.name,
        departmentName: e.department?.name || "JAMES BOOGIE",
        departmentId: e.departmentId,
        status: e.status,
        joinedAt: e.joinedAt ? e.joinedAt.toISOString() : null,
        punchCount: totalPunches,
      };
    });

    return {
      employees,
      total,
      page,
      pageSize,
      totalPages,
      departments,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch employees list");
    return {
      ...fallback,
      error: "Gagal memuat daftar karyawan dari server.",
    };
  }
}

/**
 * Fetches detailed profile, monthly attendance calendar, and adjustments for a single employee.
 */
export async function getEmployeeDetail(
  employeeId: string,
  year = 2026,
  month = 9
): Promise<EmployeeDetailResult> {
  await connection();
  await requireSession();

  const fallback: EmployeeDetailResult = {
    employee: null,
    year,
    month,
    daysInMonth: 30,
    calendarDays: [],
    adjustments: [],
    error: null,
  };

  try {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        department: true,
        pinAliases: true,
      },
    });

    if (!employee) {
      return { ...fallback, error: "Karyawan tidak ditemukan." };
    }

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startDate = new Date(Date.UTC(year, month - 1, 1));
    const endDate = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));

    // Parallel fetch assignments, attendance days, and adjustments
    const [assignments, attendanceDays, adjustments] = await Promise.all([
      prisma.scheduleAssignment.findMany({
        where: {
          employeeId,
          date: { gte: startDate, lte: endDate },
        },
        include: { shift: true },
      }),
      prisma.attendanceDay.findMany({
        where: {
          employeeId,
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.adjustment.findMany({
        where: { employeeId },
        orderBy: { createdAt: "desc" },
        include: {
          createdBy: { select: { name: true } },
        },
      }),
    ]);

    const assignmentMap = new Map(
      assignments.map((a) => [a.date.toISOString().slice(0, 10), a])
    );
    const attendanceMap = new Map(
      attendanceDays.map((ad) => [ad.date.toISOString().slice(0, 10), ad])
    );

    // Weekday abbreviations matching Sheet 1 of standard report: SIL, RAB, KAM, JUM, SAB, MIN, SEN
    const dayNames = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

    const calendarDays: CalendarDayItem[] = [];
    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    for (let day = 1; day <= daysInMonth; day++) {
      const dObj = new Date(Date.UTC(year, month - 1, day));
      const dateStr = dObj.toISOString().slice(0, 10);
      const dayName = dayNames[dObj.getUTCDay()];

      const assignment = assignmentMap.get(dateStr);
      const att = attendanceMap.get(dateStr);

      let scheduleCode = "1";
      let shiftName = "Shift 1 (09:00 - 18:00)";
      if (assignment) {
        if (assignment.specialCode === 25) {
          scheduleCode = "25";
          shiftName = "Cuti Khusus (25)";
        } else if (assignment.specialCode === 26) {
          scheduleCode = "26";
          shiftName = "Keluar Khusus (26)";
        } else if (assignment.shift) {
          scheduleCode = String(assignment.shift.code);
          shiftName = `${assignment.shift.name} (${assignment.shift.startTime} - ${assignment.shift.endTime})`;
        } else if (assignment.shiftId === null) {
          scheduleCode = "LIBUR";
          shiftName = "Libur";
        }
      }

      calendarDays.push({
        day,
        dateStr,
        dayName,
        scheduleCode,
        shiftName,
        status: att ? att.status : "ABSENT",
        firstIn: att?.firstIn ? timeFormatter.format(att.firstIn) : null,
        lastOut: att?.lastOut ? timeFormatter.format(att.lastOut) : null,
        lateMin: att ? att.lateMin : 0,
        earlyLeaveMin: att ? att.earlyLeaveMin : 0,
        workedMin: att ? att.workedMin : 0,
        flags: (att?.flags as string[]) || [],
      });
    }

    const formattedAdjustments: EmployeeAdjustmentItem[] = adjustments.map((adj) => ({
      id: adj.id,
      dateStr: adj.date.toISOString().slice(0, 10),
      field: adj.field,
      oldValue: adj.oldValue,
      newValue: adj.newValue,
      reason: adj.reason,
      createdByName: adj.createdBy.name || "Administrator",
      createdAt: adj.createdAt.toISOString(),
    }));

    return {
      employee: {
        id: employee.id,
        pin: employee.pin,
        employeeNo: employee.employeeNo,
        photoPath: employee.photoPath,
        photoUpdatedAt: employee.photoUpdatedAt ? employee.photoUpdatedAt.toISOString() : null,
        name: employee.name,
        departmentName: employee.department?.name || "JAMES BOOGIE",
        status: employee.status,
        joinedAt: employee.joinedAt ? employee.joinedAt.toISOString() : null,
        notes: employee.notes,
        pinAliases: employee.pinAliases.map((a) => a.pin),
      },
      year,
      month,
      daysInMonth,
      calendarDays,
      adjustments: formattedAdjustments,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch employee detail");
    return {
      ...fallback,
      error: "Gagal memuat detail profil dan kehadiran karyawan.",
    };
  }
}
