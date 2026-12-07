"use server";

// Server Actions for Employee Directory and Employee Detail View
// Supports search, department filter, status filter, pagination, photo management,
// tenure formatting, today's real attendance chip, and monthly calendar attendance.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AttendanceStatus, EmployeeStatus, Prisma, UserRole } from "@prisma/client";
import { requireRole, requireSession } from "@/lib/auth-guard";
import { deletePhotoFiles, processAndSavePhoto, validatePhotoBuffer } from "@/lib/photo-storage";
import { calculateTenure, getCurrentWibMonth } from "@/lib/employee-utils";
import { AttendanceScheduleService } from "@/server/attendance/schedule";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";
import { computeAttendanceDay } from "@/server/attendance/engine";

export interface TodayAttendanceChip {
  status: string;
  label: string;
  tone: "emerald" | "amber" | "rose" | "slate" | "blue";
}

export interface EmployeeListItem {
  id: string;
  pin: string;
  employeeNo: string | null;
  photoPath: string | null;
  photoUpdatedAt: string | null;
  name: string;
  jobTitle: string | null;
  bankAccount: string | null;
  departmentName: string;
  departmentId: string | null;
  status: EmployeeStatus;
  isAttendanceExempt: boolean;
  joinedAt: string | null;
  leftAt: string | null;
  tenureFormatted: string;
  todayAttendance: TodayAttendanceChip;
  punchCount: number;
}

export interface EmployeesDataResult {
  employees: EmployeeListItem[];
  total: number;
  activeCount: number;
  archivedCount: number;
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

export interface EmployeeAttendanceSummary {
  workingDays: number;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  sickDays: number;
  permissionDays: number;
  absentDays: number;
  totalLateMin: number;
  totalWorkedMin: number;
}

export interface EmployeeDetailResult {
  employee: {
    id: string;
    pin: string;
    employeeNo: string | null;
    photoPath: string | null;
    photoUpdatedAt: string | null;
    name: string;
    jobTitle?: string | null;
    bankAccount?: string | null;
    departmentName: string;
    departmentId?: string | null;
    status: EmployeeStatus;
    isAttendanceExempt: boolean;
    joinedAt: string | null;
    tenureFormatted?: string;
    notes: string | null;
    pinAliases?: string[];
  } | null;
  year: number;
  month: number;
  daysInMonth: number;
  calendarDays: CalendarDayItem[];
  adjustments: EmployeeAdjustmentItem[];
  summary: EmployeeAttendanceSummary;
  error: string | null;
}

/**
 * Fetches paginated employee list with search and filters, including tenure and today's real attendance.
 */
export async function getEmployeesData(params?: {
  search?: string;
  departmentId?: string;
  status?: string;
  tab?: "active" | "archived";
  page?: number;
  pageSize?: number;
}): Promise<EmployeesDataResult> {
  await connection();
  const session = await requireSession();
  const canViewBankAccount = session.user.role === UserRole.ADMIN || session.user.role === UserRole.HR;

  const page = Math.max(1, params?.page || 1);
  const pageSize = Math.min(60, Math.max(5, params?.pageSize || 24));
  const skip = (page - 1) * pageSize;
  const tab = params?.tab === "archived" ? "archived" : "active";

  const fallback: EmployeesDataResult = {
    employees: [],
    total: 0,
    activeCount: 0,
    archivedCount: 0,
    page,
    pageSize,
    totalPages: 0,
    departments: [],
    error: null,
  };

  try {
    const where: Prisma.EmployeeWhereInput = {};

    if (tab === "archived") {
      where.status = EmployeeStatus.INACTIVE;
      where.leftAt = { not: null };
    } else if (params?.status && params.status !== "ALL") {
      where.status = params.status as EmployeeStatus;
    } else {
      where.status = EmployeeStatus.ACTIVE;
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

    const [total, activeCount, archivedCount, emps, departments] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.count({ where: { status: EmployeeStatus.ACTIVE } }),
      prisma.employee.count({
        where: { status: EmployeeStatus.INACTIVE, leftAt: { not: null } },
      }),
      prisma.employee.findMany({
        where,
        skip,
        take: pageSize,
        orderBy:
          tab === "archived"
            ? [{ leftAt: "desc" }, { name: "asc" }]
            : [{ joinedAt: { sort: "asc", nulls: "last" } }, { employeeNo: "asc" }, { name: "asc" }],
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
    const empIds = emps.map((e) => e.id);

    // Calculate today's date in WIB
    const todayWibStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const todayStartUtc = new Date(`${todayWibStr}T00:00:00.000Z`);
    const todayEndUtc = new Date(`${todayWibStr}T23:59:59.999Z`);

    const [punchCounts, todayAttendanceRows] = await Promise.all([
      prisma.punch.groupBy({
        by: ["pin"],
        where: { pin: { in: allPins } },
        _count: { _all: true },
      }),
      prisma.attendanceDay.findMany({
        where: {
          employeeId: { in: empIds },
          date: { gte: todayStartUtc, lte: todayEndUtc },
        },
      }),
    ]);

    const punchMap = new Map(punchCounts.map((pc) => [pc.pin, pc._count._all]));
    const todayAttMap = new Map(todayAttendanceRows.map((ad) => [ad.employeeId, ad]));

    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const totalPages = Math.ceil(total / pageSize);

    const employees: EmployeeListItem[] = emps.map((e) => {
      const pinsForEmp = [e.pin, ...e.pinAliases.map((a) => a.pin)];
      const totalPunches = pinsForEmp.reduce((sum, p) => sum + (punchMap.get(p) || 0), 0);
      const tenure = calculateTenure(e.joinedAt);

      // Resolve today's attendance chip
      const att = todayAttMap.get(e.id);
      let chip: TodayAttendanceChip = e.isAttendanceExempt
        ? {
            status: "EXEMPT",
            label: "Bebas Absen",
            tone: "blue",
          }
        : {
            status: "NOT_CHECKED_IN",
            label: "Belum masuk",
            tone: "slate",
          };

      if (att) {
        if (att.status === "PRESENT") {
          const timeStr = att.firstIn ? timeFormatter.format(att.firstIn) : "08:55";
          chip = { status: "PRESENT", label: `Masuk ${timeStr}`, tone: "emerald" };
        } else if (att.status === "LATE" || att.status === "LATE_AND_EARLY") {
          chip = {
            status: "LATE",
            label: att.lateMin > 0 ? `Terlambat ${att.lateMin} menit` : "Terlambat",
            tone: "amber",
          };
        } else if (att.status === "EARLY_LEAVE") {
          chip = {
            status: "EARLY_LEAVE",
            label: att.earlyLeaveMin > 0 ? `Pulang awal ${att.earlyLeaveMin} menit` : "Pulang awal",
            tone: "amber",
          };
        } else if (att.status === "HOLIDAY") {
          chip = { status: "HOLIDAY", label: "Libur", tone: "slate" };
        } else if (att.status === "LEAVE") {
          chip = { status: "LEAVE", label: "Cuti / Izin", tone: "blue" };
        } else if (att.status === "ABSENT") {
          chip = { status: "ABSENT", label: "Absen", tone: "rose" };
        } else if (att.status === "INCOMPLETE") {
          const inTime = att.firstIn ? timeFormatter.format(att.firstIn) : null;
          chip = {
            status: "INCOMPLETE",
            label: inTime ? `Masuk ${inTime}` : "1 Tap",
            tone: "amber",
          };
        } else if (att.firstIn) {
          chip = {
            status: "PRESENT",
            label: `Masuk ${timeFormatter.format(att.firstIn)}`,
            tone: "emerald",
          };
        }
      }

      return {
        id: e.id,
        pin: e.pin,
        employeeNo: e.employeeNo,
        photoPath: e.photoPath,
        photoUpdatedAt: e.photoUpdatedAt ? e.photoUpdatedAt.toISOString() : null,
        name: e.name,
        jobTitle: e.jobTitle,
        bankAccount: canViewBankAccount ? (e.bankAccount || null) : null,
        departmentName: e.department?.name || "JAMES BOOGIE",
        departmentId: e.departmentId,
        status: e.status,
        isAttendanceExempt: e.isAttendanceExempt,
        joinedAt: e.joinedAt ? e.joinedAt.toISOString() : null,
        leftAt: e.leftAt ? e.leftAt.toISOString() : null,
        tenureFormatted: tenure,
        todayAttendance: chip,
        punchCount: totalPunches,
      };
    });

    return {
      employees,
      total,
      activeCount,
      archivedCount,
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
 * Defaults to current month in WIB if year and month are omitted.
 */
export async function getEmployeeDetail(
  employeeId: string,
  year?: number,
  month?: number
): Promise<EmployeeDetailResult> {
  await connection();
  const session = await requireSession();
  const canViewBankAccount = session.user.role === UserRole.ADMIN || session.user.role === UserRole.HR;

  const wibCurrent = getCurrentWibMonth();
  const effectiveYear = year && year > 1900 ? year : wibCurrent.year;
  const effectiveMonth = month && month >= 1 && month <= 12 ? month : wibCurrent.month;

  const fallback: EmployeeDetailResult = {
    employee: null,
    year: effectiveYear,
    month: effectiveMonth,
    daysInMonth: 30,
    calendarDays: [],
    adjustments: [],
    summary: {
      workingDays: 0,
      presentDays: 0,
      onTimeDays: 0,
      lateDays: 0,
      sickDays: 0,
      permissionDays: 0,
      absentDays: 0,
      totalLateMin: 0,
      totalWorkedMin: 0,
    },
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

    const daysInMonth = new Date(Date.UTC(effectiveYear, effectiveMonth, 0)).getUTCDate();
    const startDate = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, 1));
    const endDate = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, daysInMonth, 23, 59, 59, 999));

    // Parallel fetch assignments, attendance days, adjustments, and holidays
    const [assignments, attendanceDays, adjustments, holidays] = await Promise.all([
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
      prisma.holiday.findMany({
        where: {
          date: { gte: startDate, lte: endDate },
        },
      }),
    ]);

    const assignmentMap = new Map(
      assignments.map((a) => [a.date.toISOString().slice(0, 10), a])
    );
    const attendanceMap = new Map(
      attendanceDays.map((ad) => [ad.date.toISOString().slice(0, 10), ad])
    );
    const holidayMap = new Map(
      holidays.map((h) => [h.date.toISOString().slice(0, 10), h])
    );

    // Weekday abbreviations matching Sheet 1 of standard report: SIL, RAB, KAM, JUM, SAB, MIN, SEN
    const dayNames = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

    const calendarDays: CalendarDayItem[] = [];
    const todayWibStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    for (let day = 1; day <= daysInMonth; day++) {
      const dObj = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, day));
      const dateStr = dObj.toISOString().slice(0, 10);
      const dayName = dayNames[dObj.getUTCDay()];

      const assignment = assignmentMap.get(dateStr);
      const att = attendanceMap.get(dateStr);
      const holiday = holidayMap.get(dateStr);

      const isHoliday = Boolean(holiday);
      const isWeekend = dayName === "SAB" || dayName === "MIN";
      let scheduleCode = isHoliday || isWeekend ? "LIBUR" : "1";
      let shiftName = isHoliday
        ? `Libur Nasional (${holiday!.name})`
        : isWeekend
        ? "Libur Akhir Pekan"
        : "Jam Kerja Fleksibel (8 Jam)";
      if (assignment && !isHoliday) {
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

      const dayAdjs = adjustments.filter(
        (a) => a.date.toISOString().slice(0, 10) === dateStr
      );
      const statusAdj = dayAdjs.find((a) => a.field === "status");
      const dayFlags = [...((att?.flags as string[]) || [])];
      if (statusAdj && !dayFlags.includes(statusAdj.newValue)) {
        dayFlags.push(statusAdj.newValue);
      }

      const isManualLibur = dayFlags.includes("LIBUR") || statusAdj?.newValue === "LIBUR";
      if (isManualLibur && !isHoliday && !isWeekend) {
        scheduleCode = "LIBUR";
        shiftName = "Libur (Jadwal Khusus)";
      }

      calendarDays.push({
        day,
        dateStr,
        dayName,
        scheduleCode,
        shiftName,
        status: att
          ? att.status
          : isHoliday || isWeekend || isManualLibur
          ? "HOLIDAY"
          : statusAdj?.newValue
          ? (statusAdj.newValue === "MANGKIR" ? "ABSENT" : "LEAVE")
          : dateStr > todayWibStr
          ? "UPCOMING"
          : "ABSENT",
        firstIn: att?.firstIn ? timeFormatter.format(att.firstIn) : null,
        lastOut: att?.lastOut ? timeFormatter.format(att.lastOut) : null,
        lateMin: att ? att.lateMin : 0,
        earlyLeaveMin: att ? att.earlyLeaveMin : 0,
        workedMin: att ? att.workedMin : 0,
        flags: dayFlags,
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

    let workingDays = 0;
    let presentDays = 0;
    let onTimeDays = 0;
    let lateDays = 0;
    let sickDays = 0;
    let permissionDays = 0;
    let absentDays = 0;
    let totalLateMin = 0;
    let totalWorkedMin = 0;

    for (const d of calendarDays) {
      const isCompanyWorkday =
        d.dayName !== "SAB" && d.dayName !== "MIN" && !holidayMap.has(d.dateStr);
      const isEmployeeWorkday = isCompanyWorkday && d.scheduleCode !== "LIBUR";
      if (isCompanyWorkday) {
        workingDays++;
      }

      if (d.flags.includes("SAKIT")) {
        sickDays++;
      } else if (d.flags.includes("IZIN")) {
        permissionDays++;
      } else if (d.flags.includes("MANGKIR")) {
        absentDays++;
      } else if (d.status === "PRESENT") {
        presentDays++;
        onTimeDays++;
      } else if (d.status === "LATE" || d.status === "LATE_AND_EARLY") {
        presentDays++;
        lateDays++;
      } else if (d.status === "ABSENT" && isEmployeeWorkday) {
        absentDays++;
      }

      totalLateMin += d.lateMin;
      totalWorkedMin += d.workedMin;
    }

    const summary: EmployeeAttendanceSummary = {
      workingDays,
      presentDays,
      onTimeDays,
      lateDays,
      sickDays,
      permissionDays,
      absentDays,
      totalLateMin,
      totalWorkedMin,
    };

    return {
      employee: {
        id: employee.id,
        pin: employee.pin,
        employeeNo: employee.employeeNo,
        photoPath: employee.photoPath,
        photoUpdatedAt: employee.photoUpdatedAt ? employee.photoUpdatedAt.toISOString() : null,
        name: employee.name,
        jobTitle: employee.jobTitle,
        bankAccount: canViewBankAccount ? employee.bankAccount : null,
        departmentName: employee.department?.name || "JAMES BOOGIE",
        departmentId: employee.departmentId,
        status: employee.status,
        isAttendanceExempt: employee.isAttendanceExempt,
        joinedAt: employee.joinedAt ? employee.joinedAt.toISOString() : null,
        tenureFormatted: calculateTenure(employee.joinedAt),
        notes: employee.notes,
        pinAliases: employee.pinAliases.map((a) => a.pin),
      },
      year: effectiveYear,
      month: effectiveMonth,
      daysInMonth,
      calendarDays,
      adjustments: formattedAdjustments,
      summary,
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

export interface UpdateEmployeeInput {
  id: string;
  name: string;
  jobTitle?: string | null;
  bankAccount?: string | null;
  employeeNo: string;
  departmentId: string;
  joinedAt: string; // YYYY-MM-DD
  status: EmployeeStatus;
  isAttendanceExempt?: boolean;
  photoBase64?: string | null;
  removePhoto?: boolean;
}

export interface CreateManualEmployeeInput {
  name: string;
  employeeNo: string;
  jobTitle?: string | null;
  bankAccount?: string | null;
  departmentId: string;
  joinedAt?: string; // YYYY-MM-DD
  isAttendanceExempt: boolean;
}

/**
 * Creates a new ACTIVE employee manually (e.g. Founders / executives who do not tap fingerprint).
 * Restricted to ADMIN and HR roles.
 */
export async function createManualEmployee(
  input: CreateManualEmployeeInput
): Promise<{ success: boolean; employeeId?: string; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);

    const name = input.name.trim();
    const employeeNo = input.employeeNo.trim();
    if (!name || name.length < 2) {
      return { success: false, error: "Nama karyawan wajib diisi (minimal 2 karakter)." };
    }
    if (!employeeNo) {
      return { success: false, error: "Nomor Induk (NIK) wajib diisi." };
    }

    const existingNo = await prisma.employee.findFirst({
      where: {
        OR: [{ employeeNo }, { pin: employeeNo }],
      },
    });
    if (existingNo) {
      return {
        success: false,
        error: `Nomor Induk "${employeeNo}" sudah terdaftar atas nama ${existingNo.name}.`,
      };
    }

    const internalPin = input.isAttendanceExempt ? `EXEMPT-${employeeNo}` : employeeNo;
    const duplicatePin = await prisma.employee.findUnique({ where: { pin: internalPin } });
    const finalPin = duplicatePin ? `MANUAL-${Date.now()}` : internalPin;

    let parsedJoinedAt: Date | null = new Date();
    if (input.joinedAt) {
      const parsed = new Date(`${input.joinedAt}T00:00:00.000Z`);
      if (!isNaN(parsed.getTime())) {
        parsedJoinedAt = parsed;
      }
    }

    const created = await prisma.employee.create({
      data: {
        pin: finalPin,
        employeeNo,
        name,
        jobTitle: input.jobTitle?.trim() || null,
        bankAccount: input.bankAccount?.trim() || null,
        departmentId: input.departmentId || null,
        status: EmployeeStatus.ACTIVE,
        isAttendanceExempt: input.isAttendanceExempt,
        joinedAt: parsedJoinedAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "EMPLOYEE_CREATE_MANUAL",
        entityType: "Employee",
        entityId: created.id,
        details: {
          name: created.name,
          employeeNo: created.employeeNo,
          pin: created.pin,
          isAttendanceExempt: created.isAttendanceExempt,
        },
      },
    });

    revalidatePath("/employees");
    revalidatePath("/payroll");
    revalidatePath("/");
    revalidatePath("/statistics");

    return { success: true, employeeId: created.id };
  } catch (err: unknown) {
    logger.error({ err, input }, "Failed to create manual employee");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menambahkan karyawan baru.",
    };
  }
}

/**
 * Updates employee profile, handles photo upload/removal, and records audit trail.
 * Restricted to ADMIN and HR roles.
 */
export async function updateEmployeeProfile(
  input: UpdateEmployeeInput
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);

    const name = input.name.trim();
    const employeeNo = input.employeeNo.trim();
    if (!name || name.length < 2) {
      return { success: false, error: "Nama karyawan wajib diisi (minimal 2 karakter)." };
    }
    if (!employeeNo || employeeNo.length < 1) {
      return { success: false, error: "Nomor Induk wajib diisi." };
    }

    // Verify existing employee
    const existing = await prisma.employee.findUnique({
      where: { id: input.id },
      include: { department: true },
    });
    if (!existing) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    // Check Nomor Induk uniqueness across other employees
    const duplicateNo = await prisma.employee.findFirst({
      where: {
        employeeNo,
        id: { not: input.id },
      },
    });
    if (duplicateNo) {
      return {
        success: false,
        error: `Nomor Induk "${employeeNo}" sudah digunakan oleh karyawan ${duplicateNo.name}.`,
      };
    }

    let parsedJoinedAt = existing.joinedAt;
    if (input.joinedAt) {
      const parsedDate = new Date(`${input.joinedAt}T00:00:00.000Z`);
      if (!isNaN(parsedDate.getTime())) {
        parsedJoinedAt = parsedDate;
      }
    }

    let newPhotoPath = existing.photoPath;
    let newPhotoUpdatedAt = existing.photoUpdatedAt;

    // Handle photo removal
    if (input.removePhoto) {
      await deletePhotoFiles(existing.photoPath);
      newPhotoPath = null;
      newPhotoUpdatedAt = null;

      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "PHOTO_DELETE",
          entityType: "Employee",
          entityId: existing.id,
          details: {
            pin: existing.pin,
            name: existing.name,
            previousPhotoPath: existing.photoPath,
          },
        },
      });
    }

    // Handle photo upload
    if (input.photoBase64 && input.photoBase64.trim().length > 0) {
      // Strip possible data URI header
      const base64Data = input.photoBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");

      const validation = validatePhotoBuffer(buffer);
      if (!validation.valid) {
        return { success: false, error: validation.error || "File foto tidak valid." };
      }

      // Remove existing photo if any
      if (existing.photoPath) {
        await deletePhotoFiles(existing.photoPath);
      }

      const saved = await processAndSavePhoto(existing.id, buffer);
      newPhotoPath = saved.photoPath;
      newPhotoUpdatedAt = new Date();

      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "PHOTO_UPDATE",
          entityType: "Employee",
          entityId: existing.id,
          details: {
            pin: existing.pin,
            name: existing.name,
            photoPath: saved.photoPath,
          },
        },
      });
    }

    // Status transition rules: deactivating sets leftAt, activating clears leftAt
    let leftAt = existing.leftAt;
    if (input.status === EmployeeStatus.INACTIVE && existing.status !== EmployeeStatus.INACTIVE) {
      leftAt = new Date();
    } else if (input.status === EmployeeStatus.ACTIVE && existing.status === EmployeeStatus.INACTIVE) {
      leftAt = null;
    }

    const updated = await prisma.employee.update({
      where: { id: input.id },
      data: {
        name,
        jobTitle: input.jobTitle !== undefined ? (input.jobTitle?.trim() || null) : existing.jobTitle,
        bankAccount: input.bankAccount !== undefined ? (input.bankAccount?.trim() || null) : existing.bankAccount,
        employeeNo,
        departmentId: input.departmentId,
        joinedAt: parsedJoinedAt,
        status: input.status,
        isAttendanceExempt:
          input.isAttendanceExempt !== undefined
            ? input.isAttendanceExempt
            : existing.isAttendanceExempt,
        leftAt,
        photoPath: newPhotoPath,
        photoUpdatedAt: newPhotoUpdatedAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "EMPLOYEE_UPDATE",
        entityType: "Employee",
        entityId: updated.id,
        details: {
          pin: updated.pin,
          previous: {
            name: existing.name,
            employeeNo: existing.employeeNo,
            departmentId: existing.departmentId,
            status: existing.status,
          },
          updated: {
            name: updated.name,
            employeeNo: updated.employeeNo,
            departmentId: updated.departmentId,
            status: updated.status,
          },
        },
      },
    });

    revalidatePath("/employees");
    revalidatePath("/employees/pending");
    revalidatePath("/");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, employeeId: input.id }, "Failed to update employee profile");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal memperbarui data karyawan.",
    };
  }
}

/**
 * Moves an active employee into Archived / Former Employee status (Resign).
 */
export async function archiveEmployee(
  employeeId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!existing) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: EmployeeStatus.INACTIVE,
        leftAt: existing.leftAt ?? new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "ARCHIVE_EMPLOYEE",
        entityType: "Employee",
        entityId: existing.id,
        details: { name: existing.name, pin: existing.pin, employeeNo: existing.employeeNo },
      },
    });

    revalidatePath("/employees");
    revalidatePath("/");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, employeeId }, "Failed to archive employee");
    return { success: false, error: err instanceof Error ? err.message : "Gagal mengarsipkan karyawan." };
  }
}

/**
 * Restores an archived / former employee back to ACTIVE status.
 */
export async function restoreEmployeeToActive(
  employeeId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!existing) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        status: EmployeeStatus.ACTIVE,
        leftAt: null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "RESTORE_ACTIVE_EMPLOYEE",
        entityType: "Employee",
        entityId: existing.id,
        details: { name: existing.name, pin: existing.pin, employeeNo: existing.employeeNo },
      },
    });

    revalidatePath("/employees");
    revalidatePath("/");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, employeeId }, "Failed to restore employee to active");
    return { success: false, error: err instanceof Error ? err.message : "Gagal mengaktifkan kembali karyawan." };
  }
}

/**
 * Permanently deletes an employee record, uploaded photo, and cascaded attendance/payroll history.
 */
export async function deleteEmployeePermanently(
  employeeId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!existing) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    if (existing.photoPath) {
      await deletePhotoFiles(existing.photoPath);
    }

    await prisma.employee.delete({ where: { id: employeeId } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "DELETE_EMPLOYEE_PERMANENT",
        entityType: "Employee",
        entityId: existing.id,
        details: {
          name: existing.name,
          pin: existing.pin,
          employeeNo: existing.employeeNo,
          status: existing.status,
        },
      },
    });

    revalidatePath("/employees");
    revalidatePath("/employees/pending");
    revalidatePath("/");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, employeeId }, "Failed to permanently delete employee");
    return { success: false, error: err instanceof Error ? err.message : "Gagal menghapus data karyawan secara permanen." };
  }
}

/**
 * Removes photo for a specific employee.
 */
export async function removeEmployeePhoto(
  employeeId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);

    const existing = await prisma.employee.findUnique({
      where: { id: employeeId },
    });
    if (!existing || !existing.photoPath) {
      return { success: false, error: "Karyawan atau foto tidak ditemukan." };
    }

    await deletePhotoFiles(existing.photoPath);

    await prisma.employee.update({
      where: { id: employeeId },
      data: {
        photoPath: null,
        photoUpdatedAt: null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "PHOTO_DELETE",
        entityType: "Employee",
        entityId: existing.id,
        details: {
          pin: existing.pin,
          name: existing.name,
          deletedPhotoPath: existing.photoPath,
        },
      },
    });

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, employeeId }, "Failed to remove employee photo");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menghapus foto karyawan.",
    };
  }
}

export async function adjustEmployeeDayStatus(input: {
  employeeId: string;
  dateStr: string;
  statusType: "SAKIT" | "IZIN" | "LIBUR" | "HADIR" | "RESET";
  checkInTime?: string; // "HH:MM" (WIB) for HADIR
  checkOutTime?: string; // "HH:MM" (WIB) for HADIR
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  await connection();
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const { employeeId, dateStr, statusType } = input;
    const dateUtcZero = new Date(`${dateStr}T00:00:00.000Z`);

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
    });
    if (!employee) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    if (statusType === "RESET") {
      await prisma.adjustment.deleteMany({
        where: {
          employeeId,
          date: dateUtcZero,
          field: "status",
        },
      });

      const rawPunches = await prisma.punch.count({
        where: {
          pin: employee.pin,
          punchTime: {
            gte: new Date(`${dateStr}T00:00:00.000+07:00`),
            lte: new Date(`${dateStr}T23:59:59.999+07:00`),
          },
        },
      });

      if (rawPunches === 0) {
        await prisma.attendanceDay.deleteMany({
          where: {
            employeeId,
            date: dateUtcZero,
          },
        });
      } else {
        await AttendanceScheduleService.recomputeEmployeeDays(
          employeeId,
          [dateUtcZero]
        );
      }

      revalidatePath(`/employees/${employeeId}`);
      revalidatePath("/attendance");
      revalidatePath("/reports");
      revalidatePath("/payroll");
      revalidatePath("/statistics");
      revalidatePath("/");
      return { success: true };
    }

    if (statusType === "HADIR") {
      const inTime = (input.checkInTime || "").trim().replace(".", ":");
      const outTime = (input.checkOutTime || "").trim().replace(".", ":");
      if (!/^\d{2}:\d{2}$/.test(inTime) || !/^\d{2}:\d{2}$/.test(outTime)) {
        return { success: false, error: "Jam Masuk dan Jam Keluar wajib diisi (format HH:MM)." };
      }

      const inUtc = convertDeviceTimeToUtc(`${dateStr} ${inTime}:00`, "Asia/Jakarta");
      const outUtc = convertDeviceTimeToUtc(`${dateStr} ${outTime}:00`, "Asia/Jakarta");
      if (outUtc.getTime() <= inUtc.getTime()) {
        return { success: false, error: "Jam Keluar harus lebih besar daripada Jam Masuk." };
      }

      const computed = computeAttendanceDay({
        employeeId,
        dateStr,
        punches: [inUtc, outUtc],
        shift: null,
        scheduleCode: "1",
      });

      // Replace prior manual status adjustment for this date
      await prisma.adjustment.deleteMany({
        where: { employeeId, date: dateUtcZero, field: "status" },
      });

      const reason = input.reason?.trim() || `Lengkapi tap manual (${inTime} - ${outTime})`;
      await prisma.adjustment.create({
        data: {
          employeeId,
          date: dateUtcZero,
          field: "status",
          oldValue: "INCOMPLETE",
          newValue: `HADIR (${inTime}-${outTime})`,
          category: "Lengkapi Tap",
          reason,
          createdById: session.user.id,
        },
      });

      await prisma.attendanceDay.upsert({
        where: {
          employeeId_date: {
            employeeId,
            date: dateUtcZero,
          },
        },
        create: {
          employeeId,
          date: dateUtcZero,
          firstIn: inUtc,
          lastOut: outUtc,
          status: computed.status,
          flags: ["MANUAL_TAP_COMPLETED"],
          lateMin: computed.lateMin,
          earlyLeaveMin: computed.earlyLeaveMin,
          absentMin: computed.absentMin,
          workedMin: computed.workedMin,
        },
        update: {
          firstIn: inUtc,
          lastOut: outUtc,
          status: computed.status,
          flags: ["MANUAL_TAP_COMPLETED"],
          lateMin: computed.lateMin,
          earlyLeaveMin: computed.earlyLeaveMin,
          absentMin: computed.absentMin,
          workedMin: computed.workedMin,
        },
      });

      revalidatePath(`/employees/${employeeId}`);
      revalidatePath("/attendance");
      revalidatePath("/reports");
      revalidatePath("/payroll");
      revalidatePath("/statistics");
      revalidatePath("/");
      return { success: true };
    }

    let targetStatus: AttendanceStatus = AttendanceStatus.HOLIDAY;
    let label = "Libur";
    if (statusType === "SAKIT") {
      targetStatus = AttendanceStatus.LEAVE;
      label = "Sakit";
    } else if (statusType === "IZIN") {
      targetStatus = AttendanceStatus.LEAVE;
      label = "Izin";
    } else if (statusType === "LIBUR") {
      targetStatus = AttendanceStatus.HOLIDAY;
      label = "Libur";
    }

    const defaultReason = input.reason?.trim() || `Penyesuaian status kehadiran: ${label}`;

    await prisma.adjustment.deleteMany({
      where: { employeeId, date: dateUtcZero, field: "status" },
    });

    await prisma.adjustment.create({
      data: {
        employeeId,
        date: dateUtcZero,
        field: "status",
        oldValue: "ABSENT",
        newValue: statusType,
        category: label,
        reason: defaultReason,
        createdById: session.user.id,
      },
    });

    await prisma.attendanceDay.upsert({
      where: {
        employeeId_date: {
          employeeId,
          date: dateUtcZero,
        },
      },
      create: {
        employeeId,
        date: dateUtcZero,
        status: targetStatus,
        flags: [statusType, "MANUAL_ADJUSTED"],
        lateMin: 0,
        earlyLeaveMin: 0,
        absentMin: 0,
        workedMin: 0,
      },
      update: {
        status: targetStatus,
        flags: [statusType, "MANUAL_ADJUSTED"],
        lateMin: 0,
        earlyLeaveMin: 0,
        absentMin: 0,
        workedMin: 0,
      },
    });

    revalidatePath(`/employees/${employeeId}`);
    revalidatePath("/attendance");
    revalidatePath("/reports");
    revalidatePath("/payroll");
    revalidatePath("/");

    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, input }, "Failed to adjust employee day status");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyesuaikan status kehadiran.",
    };
  }
}

