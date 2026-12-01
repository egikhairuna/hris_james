"use server";

// Server Actions for Payroll, Salary Calculation, and Payslip Generation
// Supports attendance summary ingestion, flexible salary inputs, deductions,
// PDF export, and email delivery.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth-guard";
import { getCurrentWibMonth } from "@/lib/employee-utils";
import {
  buildWhatsAppSlipText,
  computePayrollAmounts,
  parseBankAndAccount,
} from "@/lib/payroll-utils";

export interface PayrollEmployeeOption {
  id: string;
  pin: string;
  employeeNo: string | null;
  name: string;
  departmentName: string;
  jobTitle: string | null;
  bankAccount: string | null;
  isAttendanceExempt?: boolean;
}

export interface PayrollAttendanceSummary {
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

export interface PayrollRecordItem {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNo: string;
  departmentName: string;
  jobTitle: string | null;
  periodYear: number;
  periodMonth: number;
  workingDays: number;
  presentDays: number;
  sickDays: number;
  permissionDays: number;
  absentDays: number;
  lateMinutes: number;
  overtimeHours: number;
  baseSalary: number;
  allowance: number;
  overtimePay: number;
  bonus: number;
  otherEarnings: number;
  deductionLate: number;
  deductionAbsent: number;
  deductionBpjs: number;
  deductionLoan: number;
  deductionSavings: number;
  otherDeductions: number;
  remainingLoan: number;
  totalSavings: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  whatsappSlipText: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PayrollDataResult {
  employees: PayrollEmployeeOption[];
  selectedEmployee: PayrollEmployeeOption | null;
  year: number;
  month: number;
  attendanceSummary: PayrollAttendanceSummary;
  savedRecord: PayrollRecordItem | null;
  monthRecords: PayrollRecordItem[];
  error: string | null;
}

export async function getPayrollData(params?: {
  year?: number;
  month?: number;
  employeeId?: string;
}): Promise<PayrollDataResult> {
  await connection();
  await requireRole(UserRole.ADMIN, UserRole.HR);

  const wib = getCurrentWibMonth();
  const effectiveYear = params?.year && params.year > 1970 ? params.year : wib.year;
  const effectiveMonth = params?.month && params.month >= 1 && params.month <= 12 ? params.month : wib.month;

  const fallback: PayrollDataResult = {
    employees: [],
    selectedEmployee: null,
    year: effectiveYear,
    month: effectiveMonth,
    attendanceSummary: {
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
    savedRecord: null,
    monthRecords: [],
    error: null,
  };

  try {
    const rawEmployees = await prisma.employee.findMany({
      where: { status: "ACTIVE" },
      orderBy: { pin: "asc" },
      include: { department: true },
    });

    const employees: PayrollEmployeeOption[] = rawEmployees.map((e) => ({
      id: e.id,
      pin: e.pin,
      employeeNo: e.employeeNo,
      name: e.name,
      departmentName: e.department?.name || "JAMES BOOGIE",
      jobTitle: e.jobTitle,
      bankAccount: e.bankAccount || null,
    }));

    if (employees.length === 0) {
      return { ...fallback, error: "Belum ada karyawan aktif yang terdaftar." };
    }

    const selectedEmp =
      employees.find((e) => e.id === params?.employeeId) || employees[0];

    const daysInMonth = new Date(Date.UTC(effectiveYear, effectiveMonth, 0)).getUTCDate();
    const startDate = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, 1));
    const endDate = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, daysInMonth, 23, 59, 59, 999));

    const [attendanceDays, adjustments, holidays, existingRecord, allMonthRecords] = await Promise.all([
      prisma.attendanceDay.findMany({
        where: {
          employeeId: selectedEmp.id,
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.adjustment.findMany({
        where: {
          employeeId: selectedEmp.id,
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.holiday.findMany({
        where: {
          date: { gte: startDate, lte: endDate },
        },
      }),
      prisma.payrollRecord.findUnique({
        where: {
          employeeId_periodYear_periodMonth: {
            employeeId: selectedEmp.id,
            periodYear: effectiveYear,
            periodMonth: effectiveMonth,
          },
        },
      }),
      prisma.payrollRecord.findMany({
        where: {
          periodYear: effectiveYear,
          periodMonth: effectiveMonth,
        },
        include: {
          employee: {
            include: { department: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const attMap = new Map(
      attendanceDays.map((ad) => [ad.date.toISOString().slice(0, 10), ad])
    );
    const holidayDateSet = new Set(
      holidays.map((h) => h.date.toISOString().slice(0, 10))
    );
    const todayWibStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    let workingDays = 0;
    let presentDays = 0;
    let onTimeDays = 0;
    let lateDays = 0;
    let sickDays = 0;
    let permissionDays = 0;
    let absentDays = 0;
    let totalLateMin = 0;
    let totalWorkedMin = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dObj = new Date(Date.UTC(effectiveYear, effectiveMonth - 1, d));
      const dateStr = dObj.toISOString().slice(0, 10);
      const dayOfWeek = dObj.getUTCDay();
      const isHoliday = holidayDateSet.has(dateStr);
      const isWorkday = dayOfWeek !== 0 && dayOfWeek !== 6 && !isHoliday;

      if (isWorkday) {
        workingDays++;
      }

      const att = attMap.get(dateStr);
      const dayAdjs = adjustments.filter(
        (a) => a.date.toISOString().slice(0, 10) === dateStr
      );
      const statusAdj = dayAdjs.find((a) => a.field === "status");

      const flags = [...((att?.flags as string[]) || [])];
      if (statusAdj && !flags.includes(statusAdj.newValue)) {
        flags.push(statusAdj.newValue);
      }

      if (flags.includes("SAKIT")) {
        sickDays++;
      } else if (flags.includes("IZIN")) {
        permissionDays++;
      } else if (flags.includes("LIBUR")) {
        // Manual day off (e.g. Sales weekday off), not counted as absent
      } else if (flags.includes("MANGKIR")) {
        absentDays++;
      } else if (att?.status === "PRESENT") {
        presentDays++;
        onTimeDays++;
      } else if (att?.status === "LATE" || att?.status === "LATE_AND_EARLY") {
        presentDays++;
        lateDays++;
      } else if (att?.status === "EARLY_LEAVE") {
        presentDays++;
      } else if (att?.status === "INCOMPLETE" || att?.status === "HOLIDAY" || att?.status === "LEAVE") {
        // 1-tap pending review, holiday, or approved leave is not counted as unexcused absence
      } else if (isWorkday && dateStr <= todayWibStr) {
        // No attendance record or ABSENT on a past/current workday without Sakit/Izin -> auto Mangkir
        absentDays++;
      }

      if (att) {
        totalLateMin += att.lateMin;
        totalWorkedMin += att.workedMin;
      }
    }

    const attendanceSummary: PayrollAttendanceSummary = {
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

    const savedRecordItem: PayrollRecordItem | null = existingRecord
      ? {
          id: existingRecord.id,
          employeeId: existingRecord.employeeId,
          employeeName: selectedEmp.name,
          employeeNo: selectedEmp.employeeNo || selectedEmp.pin,
          departmentName: selectedEmp.departmentName,
          jobTitle: selectedEmp.jobTitle,
          periodYear: existingRecord.periodYear,
          periodMonth: existingRecord.periodMonth,
          workingDays: existingRecord.workingDays,
          presentDays: existingRecord.presentDays,
          sickDays: existingRecord.sickDays,
          permissionDays: existingRecord.permissionDays,
          absentDays: existingRecord.absentDays,
          lateMinutes: existingRecord.lateMinutes,
          overtimeHours: existingRecord.overtimeHours,
          baseSalary: existingRecord.baseSalary,
          allowance: existingRecord.allowance,
          overtimePay: existingRecord.overtimePay,
          bonus: existingRecord.bonus,
          otherEarnings: existingRecord.otherEarnings,
          deductionLate: existingRecord.deductionLate,
          deductionAbsent: existingRecord.deductionAbsent,
          deductionBpjs: existingRecord.deductionBpjs,
          deductionLoan: existingRecord.deductionLoan,
          deductionSavings: existingRecord.deductionSavings,
          otherDeductions: existingRecord.otherDeductions,
          remainingLoan: existingRecord.remainingLoan,
          totalSavings: existingRecord.totalSavings,
          grossTotal: existingRecord.grossTotal,
          deductionTotal: existingRecord.deductionTotal,
          netTotal: existingRecord.netTotal,
          whatsappSlipText: existingRecord.whatsappSlipText,
          notes: existingRecord.notes,
          createdAt: existingRecord.createdAt.toISOString(),
        }
      : null;

    const formattedMonthRecords: PayrollRecordItem[] = allMonthRecords.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      employeeName: r.employee.name,
      employeeNo: r.employee.employeeNo || r.employee.pin,
      departmentName: r.employee.department?.name || "JAMES BOOGIE",
      jobTitle: r.employee.jobTitle,
      periodYear: r.periodYear,
      periodMonth: r.periodMonth,
      workingDays: r.workingDays,
      presentDays: r.presentDays,
      sickDays: r.sickDays,
      permissionDays: r.permissionDays,
      absentDays: r.absentDays,
      lateMinutes: r.lateMinutes,
      overtimeHours: r.overtimeHours,
      baseSalary: r.baseSalary,
      allowance: r.allowance,
      overtimePay: r.overtimePay,
      bonus: r.bonus,
      otherEarnings: r.otherEarnings,
      deductionLate: r.deductionLate,
      deductionAbsent: r.deductionAbsent,
      deductionBpjs: r.deductionBpjs,
      deductionLoan: r.deductionLoan,
      deductionSavings: r.deductionSavings,
      otherDeductions: r.otherDeductions,
      remainingLoan: r.remainingLoan,
      totalSavings: r.totalSavings,
      grossTotal: r.grossTotal,
      deductionTotal: r.deductionTotal,
      netTotal: r.netTotal,
      whatsappSlipText: r.whatsappSlipText,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      employees,
      selectedEmployee: selectedEmp,
      year: effectiveYear,
      month: effectiveMonth,
      attendanceSummary,
      savedRecord: savedRecordItem,
      monthRecords: formattedMonthRecords,
      error: null,
    };
  } catch (err: unknown) {
    logger.error({ err }, "Failed to fetch payroll data");
    return {
      ...fallback,
      error: err instanceof Error ? err.message : "Gagal memuat data payroll dan kehadiran.",
    };
  }
}

export interface SavePayrollInput {
  employeeId: string;
  periodYear: number;
  periodMonth: number;
  workingDays: number;
  presentDays: number;
  sickDays: number;
  permissionDays: number;
  absentDays: number;
  lateMinutes: number;
  overtimeHours: number;
  baseSalary: number;
  allowance: number;
  overtimePay: number;
  bonus: number;
  otherEarnings: number;
  deductionLate: number;
  deductionAbsent: number;
  deductionBpjs: number;
  deductionLoan: number;
  deductionSavings: number;
  otherDeductions: number;
  remainingLoan: number;
  totalSavings: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
  whatsappSlipText?: string;
  notes?: string;
}

export async function savePayrollRecord(
  input: SavePayrollInput
): Promise<{ success: boolean; error?: string }> {
  await connection();
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);

    const record = await prisma.payrollRecord.upsert({
      where: {
        employeeId_periodYear_periodMonth: {
          employeeId: input.employeeId,
          periodYear: input.periodYear,
          periodMonth: input.periodMonth,
        },
      },
      create: {
        employeeId: input.employeeId,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth,
        workingDays: input.workingDays,
        presentDays: input.presentDays,
        sickDays: input.sickDays,
        permissionDays: input.permissionDays,
        absentDays: input.absentDays,
        lateMinutes: input.lateMinutes,
        overtimeHours: input.overtimeHours,
        baseSalary: input.baseSalary,
        allowance: input.allowance,
        overtimePay: input.overtimePay,
        bonus: input.bonus,
        otherEarnings: input.otherEarnings,
        deductionLate: input.deductionLate,
        deductionAbsent: input.deductionAbsent,
        deductionBpjs: input.deductionBpjs,
        deductionLoan: input.deductionLoan,
        deductionSavings: input.deductionSavings,
        otherDeductions: input.otherDeductions,
        remainingLoan: input.remainingLoan,
        totalSavings: input.totalSavings,
        grossTotal: input.grossTotal,
        deductionTotal: input.deductionTotal,
        netTotal: input.netTotal,
        whatsappSlipText: input.whatsappSlipText?.trim() || null,
        notes: input.notes?.trim() || null,
      },
      update: {
        workingDays: input.workingDays,
        presentDays: input.presentDays,
        sickDays: input.sickDays,
        permissionDays: input.permissionDays,
        absentDays: input.absentDays,
        lateMinutes: input.lateMinutes,
        overtimeHours: input.overtimeHours,
        baseSalary: input.baseSalary,
        allowance: input.allowance,
        overtimePay: input.overtimePay,
        bonus: input.bonus,
        otherEarnings: input.otherEarnings,
        deductionLate: input.deductionLate,
        deductionAbsent: input.deductionAbsent,
        deductionBpjs: input.deductionBpjs,
        deductionLoan: input.deductionLoan,
        deductionSavings: input.deductionSavings,
        otherDeductions: input.otherDeductions,
        remainingLoan: input.remainingLoan,
        totalSavings: input.totalSavings,
        grossTotal: input.grossTotal,
        deductionTotal: input.deductionTotal,
        netTotal: input.netTotal,
        whatsappSlipText: input.whatsappSlipText?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "SAVE_PAYROLL",
        entityType: "PayrollRecord",
        entityId: record.id,
        details: {
          employeeId: input.employeeId,
          periodYear: input.periodYear,
          periodMonth: input.periodMonth,
          netTotal: input.netTotal,
        },
      },
    });

    revalidatePath("/payroll");
    return { success: true };
  } catch (err: unknown) {
    logger.error({ err, input }, "Failed to save payroll record");
    return {
      success: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan data slip gaji.",
    };
  }
}

export interface BulkPayrollRow {
  employeeId: string;
  pin: string;
  nik: string;
  name: string;
  departmentName: string;
  jobTitle: string | null;
  bankAccount: string | null;
  bank: string;
  accountNo: string;
  isAttendanceExempt: boolean;
  // Attendance (auto from HRIS)
  workingDays: number;
  presentDays: number;
  sickDays: number;
  overtimeDays: number;
  absentDays: number; // Mangkir + Izin
  lateDays: number;
  lateMinutes: number;
  // Financials (from saved record or 0)
  hasSavedRecord: boolean;
  recordId: string | null;
  baseSalary: number;
  dailyRate: number;
  deductionAbsent: number;
  overtimePay: number;
  grossTotal: number;
  deductionLoan: number;
  deductionSavings: number;
  deductionTotal: number;
  netTotal: number;
  remainingLoan: number;
  totalSavings: number;
  notes: string;
  whatsappSlipText: string;
  // Carry-over from previous month for CSV template download
  prevBaseSalary: number;
  prevDeductionSavings: number;
  prevRemainingLoan: number;
  prevTotalSavings: number;
}

export interface BulkPayrollDataResult {
  year: number;
  month: number;
  workingDaysInMonth: number;
  rows: BulkPayrollRow[];
  error: string | null;
}

async function computeMonthlyAttendanceMap(year: number, month: number) {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));

  const [rawEmployees, allAttendance, allAdjustments, holidays] = await Promise.all([
    prisma.employee.findMany({
      where: { status: "ACTIVE" },
      include: { department: true },
      orderBy: [{ employeeNo: "asc" }, { name: "asc" }],
    }),
    prisma.attendanceDay.findMany({
      where: { date: { gte: startDate, lte: endDate } },
    }),
    prisma.adjustment.findMany({
      where: { date: { gte: startDate, lte: endDate }, field: "status" },
    }),
    prisma.holiday.findMany({
      where: { date: { gte: startDate, lte: endDate } },
    }),
  ]);

  const holidayDateSet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));
  const todayWibStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // Count standard working days in month (Mon-Fri excluding national holidays)
  let workingDaysInMonth = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dObj = new Date(Date.UTC(year, month - 1, d));
    const dateStr = dObj.toISOString().slice(0, 10);
    const dow = dObj.getUTCDay();
    if (dow !== 0 && dow !== 6 && !holidayDateSet.has(dateStr)) {
      workingDaysInMonth++;
    }
  }

  // Group attendance & adjustments by employeeId
  const attByEmp = new Map<string, Map<string, (typeof allAttendance)[number]>>();
  for (const ad of allAttendance) {
    let m = attByEmp.get(ad.employeeId);
    if (!m) {
      m = new Map();
      attByEmp.set(ad.employeeId, m);
    }
    m.set(ad.date.toISOString().slice(0, 10), ad);
  }

  const adjByEmp = new Map<string, Map<string, string>>();
  for (const adj of allAdjustments) {
    let m = adjByEmp.get(adj.employeeId);
    if (!m) {
      m = new Map();
      adjByEmp.set(adj.employeeId, m);
    }
    m.set(adj.date.toISOString().slice(0, 10), adj.newValue);
  }

  const summaryByEmp = new Map<
    string,
    {
      workingDays: number;
      presentDays: number;
      sickDays: number;
      overtimeDays: number;
      absentDays: number;
      lateDays: number;
      lateMinutes: number;
    }
  >();

  for (const emp of rawEmployees) {
    if (emp.isAttendanceExempt) {
      summaryByEmp.set(emp.id, {
        workingDays: workingDaysInMonth,
        presentDays: 0,
        sickDays: 0,
        overtimeDays: 0,
        absentDays: 0,
        lateDays: 0,
        lateMinutes: 0,
      });
      continue;
    }

    const empAttMap = attByEmp.get(emp.id);
    const empAdjMap = adjByEmp.get(emp.id);

    let presentDays = 0;
    let sickDays = 0;
    let absentDays = 0; // Mangkir + Izin (Izin = Absen)
    let lateDays = 0;
    let lateMinutes = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dObj = new Date(Date.UTC(year, month - 1, d));
      const dateStr = dObj.toISOString().slice(0, 10);
      const dow = dObj.getUTCDay();
      const isHoliday = holidayDateSet.has(dateStr);
      const isWorkday = dow !== 0 && dow !== 6 && !isHoliday;

      const att = empAttMap?.get(dateStr);
      const statusAdjVal = empAdjMap?.get(dateStr);
      const flags = [...((att?.flags as string[]) || [])];
      if (statusAdjVal && !flags.includes(statusAdjVal)) {
        flags.push(statusAdjVal);
      }

      if (flags.includes("SAKIT")) {
        sickDays++;
      } else if (flags.includes("IZIN") || flags.includes("MANGKIR")) {
        // Business rule: Izin = Absen
        absentDays++;
      } else if (flags.includes("LIBUR")) {
        // Manual day off (e.g. Sales weekday off), not counted as absent
      } else if (att?.status === "PRESENT") {
        presentDays++;
      } else if (att?.status === "LATE" || att?.status === "LATE_AND_EARLY") {
        presentDays++;
        lateDays++;
      } else if (att?.status === "EARLY_LEAVE") {
        presentDays++;
      } else if (att?.status === "INCOMPLETE" || att?.status === "HOLIDAY" || att?.status === "LEAVE") {
        // Not counted as unexcused absence
      } else if (isWorkday && dateStr <= todayWibStr) {
        absentDays++;
      }

      if (att) {
        lateMinutes += att.lateMin;
      }
    }

    const overtimeDays = Math.max(0, presentDays - workingDaysInMonth);

    summaryByEmp.set(emp.id, {
      workingDays: workingDaysInMonth,
      presentDays,
      sickDays,
      overtimeDays,
      absentDays,
      lateDays,
      lateMinutes,
    });
  }

  return { rawEmployees, workingDaysInMonth, summaryByEmp };
}

export async function getBulkPayrollData(params?: {
  year?: number;
  month?: number;
}): Promise<BulkPayrollDataResult> {
  await connection();
  await requireRole(UserRole.ADMIN, UserRole.HR);

  const wib = getCurrentWibMonth();
  const effectiveYear = params?.year && params.year > 1970 ? params.year : wib.year;
  const effectiveMonth = params?.month && params.month >= 1 && params.month <= 12 ? params.month : wib.month;

  const prevYear = effectiveMonth === 1 ? effectiveYear - 1 : effectiveYear;
  const prevMonth = effectiveMonth === 1 ? 12 : effectiveMonth - 1;

  try {
    const [{ rawEmployees, workingDaysInMonth, summaryByEmp }, currentRecords, prevRecords] =
      await Promise.all([
        computeMonthlyAttendanceMap(effectiveYear, effectiveMonth),
        prisma.payrollRecord.findMany({
          where: { periodYear: effectiveYear, periodMonth: effectiveMonth },
        }),
        prisma.payrollRecord.findMany({
          where: { periodYear: prevYear, periodMonth: prevMonth },
        }),
      ]);

    const currentMap = new Map(currentRecords.map((r) => [r.employeeId, r]));
    const prevMap = new Map(prevRecords.map((r) => [r.employeeId, r]));

    const rows: BulkPayrollRow[] = rawEmployees.map((emp) => {
      const att = summaryByEmp.get(emp.id) || {
        workingDays: workingDaysInMonth,
        presentDays: 0,
        sickDays: 0,
        overtimeDays: 0,
        absentDays: 0,
        lateDays: 0,
        lateMinutes: 0,
      };
      const saved = currentMap.get(emp.id);
      const prev = prevMap.get(emp.id);
      const { bank, accountNo } = parseBankAndAccount(emp.bankAccount);
      const nik = emp.employeeNo || emp.pin;

      const baseSalary = saved ? saved.baseSalary : 0;
      const deductionLoan = saved ? saved.deductionLoan : 0;
      const deductionSavings = saved ? saved.deductionSavings : 0;
      const remainingLoan = saved ? saved.remainingLoan : 0;
      const totalSavings = saved ? saved.totalSavings : 0;
      const notes = saved?.notes || "";

      const presentDays = saved ? saved.presentDays : att.presentDays;
      const sickDays = saved ? saved.sickDays : att.sickDays;
      const absentDays = saved ? saved.absentDays : att.absentDays;
      const overtimeDays = saved ? saved.overtimeHours : att.overtimeDays;

      const amounts = computePayrollAmounts({
        baseSalary,
        workingDays: att.workingDays,
        overtimeDays,
        absentDays,
        deductionLoan,
        deductionSavings,
        isAttendanceExempt: emp.isAttendanceExempt,
        overrideOvertimePay: saved ? saved.overtimePay : undefined,
        overrideDeductionAbsent: saved ? saved.deductionAbsent : undefined,
      });

      const whatsappSlipText =
        saved?.whatsappSlipText ||
        buildWhatsAppSlipText({
          year: effectiveYear,
          month: effectiveMonth,
          employeeNo: nik,
          employeeName: emp.name,
          bankAccount: emp.bankAccount,
          isAttendanceExempt: emp.isAttendanceExempt,
          baseSalary,
          overtimePay: amounts.overtimePay,
          deductionAbsent: amounts.deductionAbsent,
          deductionLoan,
          deductionSavings,
          remainingLoan,
          totalSavings,
          netTotal: saved ? saved.netTotal : amounts.netTotal,
          presentDays,
          sickDays,
          overtimeDays,
          absentDays,
          lateDays: att.lateDays,
          notes,
        });

      return {
        employeeId: emp.id,
        pin: emp.pin,
        nik,
        name: emp.name,
        departmentName: emp.department?.name || "JAMES BOOGIE",
        jobTitle: emp.jobTitle,
        bankAccount: emp.bankAccount,
        bank,
        accountNo,
        isAttendanceExempt: emp.isAttendanceExempt,
        workingDays: att.workingDays,
        presentDays,
        sickDays,
        overtimeDays,
        absentDays,
        lateDays: att.lateDays,
        lateMinutes: att.lateMinutes,
        hasSavedRecord: Boolean(saved),
        recordId: saved?.id || null,
        baseSalary,
        dailyRate: amounts.dailyRate,
        deductionAbsent: saved ? saved.deductionAbsent : amounts.deductionAbsent,
        overtimePay: saved ? saved.overtimePay : amounts.overtimePay,
        grossTotal: saved ? saved.grossTotal : amounts.grossTotal,
        deductionLoan,
        deductionSavings,
        deductionTotal: saved ? saved.deductionTotal : amounts.deductionTotal,
        netTotal: saved ? saved.netTotal : amounts.netTotal,
        remainingLoan,
        totalSavings,
        notes,
        whatsappSlipText,
        prevBaseSalary: prev?.baseSalary || 0,
        prevDeductionSavings: prev?.deductionSavings || 0,
        prevRemainingLoan: prev?.remainingLoan || 0,
        prevTotalSavings: prev?.totalSavings || 0,
      };
    });

    return {
      year: effectiveYear,
      month: effectiveMonth,
      workingDaysInMonth,
      rows,
      error: null,
    };
  } catch (err) {
    logger.error({ err, effectiveYear, effectiveMonth }, "Failed to fetch bulk payroll data");
    return {
      year: effectiveYear,
      month: effectiveMonth,
      workingDaysInMonth: 0,
      rows: [],
      error: "Gagal memuat data bulk payroll dari server.",
    };
  }
}

export interface BulkPayrollSaveItem {
  employeeId: string;
  baseSalary: number;
  deductionLoan: number;
  deductionSavings: number;
  remainingLoan: number;
  totalSavings: number;
  notes?: string;
  // Optional manual overrides from single-row Edit modal
  overrideOvertimePay?: number | null;
  overrideDeductionAbsent?: number | null;
  overridePresentDays?: number | null;
  overrideSickDays?: number | null;
  overrideOvertimeDays?: number | null;
  overrideAbsentDays?: number | null;
  overrideLateDays?: number | null;
}

export async function bulkSavePayrollRecords(input: {
  year: number;
  month: number;
  items: BulkPayrollSaveItem[];
}): Promise<{ success: boolean; savedCount: number; error?: string }> {
  await connection();
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    if (!input.items || input.items.length === 0) {
      return { success: false, savedCount: 0, error: "Tidak ada baris payroll untuk disimpan." };
    }

    const { rawEmployees, workingDaysInMonth, summaryByEmp } = await computeMonthlyAttendanceMap(
      input.year,
      input.month
    );
    const empMap = new Map(rawEmployees.map((e) => [e.id, e]));

    const ops = [];
    for (const item of input.items) {
      const emp = empMap.get(item.employeeId);
      if (!emp) continue;

      const att = summaryByEmp.get(emp.id) || {
        workingDays: workingDaysInMonth,
        presentDays: 0,
        sickDays: 0,
        overtimeDays: 0,
        absentDays: 0,
        lateDays: 0,
        lateMinutes: 0,
      };

      const presentDays =
        item.overridePresentDays !== undefined && item.overridePresentDays !== null
          ? item.overridePresentDays
          : att.presentDays;
      const sickDays =
        item.overrideSickDays !== undefined && item.overrideSickDays !== null
          ? item.overrideSickDays
          : att.sickDays;
      const overtimeDays =
        item.overrideOvertimeDays !== undefined && item.overrideOvertimeDays !== null
          ? item.overrideOvertimeDays
          : att.overtimeDays;
      const absentDays =
        item.overrideAbsentDays !== undefined && item.overrideAbsentDays !== null
          ? item.overrideAbsentDays
          : att.absentDays;
      const lateDays =
        item.overrideLateDays !== undefined && item.overrideLateDays !== null
          ? item.overrideLateDays
          : att.lateDays;

      const amounts = computePayrollAmounts({
        baseSalary: item.baseSalary,
        workingDays: att.workingDays,
        overtimeDays,
        absentDays,
        deductionLoan: item.deductionLoan,
        deductionSavings: item.deductionSavings,
        isAttendanceExempt: emp.isAttendanceExempt,
        overrideOvertimePay: item.overrideOvertimePay,
        overrideDeductionAbsent: item.overrideDeductionAbsent,
      });

      const nik = emp.employeeNo || emp.pin;
      const waText = buildWhatsAppSlipText({
        year: input.year,
        month: input.month,
        employeeNo: nik,
        employeeName: emp.name,
        bankAccount: emp.bankAccount,
        isAttendanceExempt: emp.isAttendanceExempt,
        baseSalary: item.baseSalary,
        overtimePay: amounts.overtimePay,
        deductionAbsent: amounts.deductionAbsent,
        deductionLoan: item.deductionLoan,
        deductionSavings: item.deductionSavings,
        remainingLoan: item.remainingLoan,
        totalSavings: item.totalSavings,
        netTotal: amounts.netTotal,
        presentDays,
        sickDays,
        overtimeDays,
        absentDays,
        lateDays,
        notes: item.notes,
      });

      ops.push(
        prisma.payrollRecord.upsert({
          where: {
            employeeId_periodYear_periodMonth: {
              employeeId: emp.id,
              periodYear: input.year,
              periodMonth: input.month,
            },
          },
          create: {
            employeeId: emp.id,
            periodYear: input.year,
            periodMonth: input.month,
            workingDays: att.workingDays,
            presentDays,
            sickDays,
            permissionDays: 0,
            absentDays,
            lateMinutes: att.lateMinutes,
            overtimeHours: overtimeDays,
            baseSalary: item.baseSalary,
            allowance: 0,
            overtimePay: amounts.overtimePay,
            bonus: 0,
            otherEarnings: 0,
            deductionLate: 0,
            deductionAbsent: amounts.deductionAbsent,
            deductionBpjs: 0,
            deductionLoan: item.deductionLoan,
            deductionSavings: item.deductionSavings,
            otherDeductions: 0,
            remainingLoan: item.remainingLoan,
            totalSavings: item.totalSavings,
            grossTotal: amounts.grossTotal,
            deductionTotal: amounts.deductionTotal,
            netTotal: amounts.netTotal,
            whatsappSlipText: waText,
            notes: item.notes?.trim() || null,
          },
          update: {
            workingDays: att.workingDays,
            presentDays,
            sickDays,
            permissionDays: 0,
            absentDays,
            lateMinutes: att.lateMinutes,
            overtimeHours: overtimeDays,
            baseSalary: item.baseSalary,
            overtimePay: amounts.overtimePay,
            deductionAbsent: amounts.deductionAbsent,
            deductionLoan: item.deductionLoan,
            deductionSavings: item.deductionSavings,
            remainingLoan: item.remainingLoan,
            totalSavings: item.totalSavings,
            grossTotal: amounts.grossTotal,
            deductionTotal: amounts.deductionTotal,
            netTotal: amounts.netTotal,
            whatsappSlipText: waText,
            notes: item.notes?.trim() || null,
          },
        })
      );
    }

    await prisma.$transaction(ops);

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "BULK_SAVE_PAYROLL",
        entityType: "PayrollRecord",
        entityId: `${input.year}-${String(input.month).padStart(2, "0")}`,
        details: {
          periodYear: input.year,
          periodMonth: input.month,
          savedCount: ops.length,
        },
      },
    });

    revalidatePath("/payroll");
    return { success: true, savedCount: ops.length };
  } catch (err: unknown) {
    logger.error({ err, year: input.year, month: input.month }, "Failed to bulk save payroll records");
    return {
      success: false,
      savedCount: 0,
      error: err instanceof Error ? err.message : "Gagal menyimpan bulk payroll.",
    };
  }
}
