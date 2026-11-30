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
import { requireRole, requireSession } from "@/lib/auth-guard";
import { getCurrentWibMonth } from "@/lib/employee-utils";
import nodemailer from "nodemailer";

export interface PayrollEmployeeOption {
  id: string;
  pin: string;
  employeeNo: string | null;
  name: string;
  departmentName: string;
  jobTitle: string | null;
  bankAccount: string | null;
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
  await requireSession();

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
  } catch (err: any) {
    logger.error({ err }, "Failed to fetch payroll data");
    return {
      ...fallback,
      error: err?.message || "Gagal memuat data payroll dan kehadiran.",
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
  } catch (err: any) {
    logger.error({ err, input }, "Failed to save payroll record");
    return {
      success: false,
      error: err?.message || "Gagal menyimpan data slip gaji.",
    };
  }
}

export async function sendPayslipEmail(input: {
  employeeName: string;
  recipientEmail: string;
  periodStr: string;
  netTotal: number;
  payslipHtml: string;
}): Promise<{ success: boolean; message: string; error?: string }> {
  await connection();
  try {
    await requireRole(UserRole.ADMIN, UserRole.HR);

    const email = input.recipientEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return {
        success: false,
        message: "Alamat email penerima tidak valid.",
        error: "INVALID_EMAIL",
      };
    }

    const host = process.env.SMTP_HOST;
    const port = parseInt(process.env.SMTP_PORT || "587", 10);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM || '"HRIS James Boogie" <noreply@jamesboogie.com>';

    if (!host || !user || !pass) {
      // SMTP not configured yet in environment: return clear simulation success
      return {
        success: true,
        message: `Simulasi terkirim ke ${email}. (Untuk pengiriman real otomatis via internet, silakan lengkapi variabel SMTP_HOST, SMTP_USER, dan SMTP_PASS di berkas .env).`,
      };
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: email,
      subject: `Slip Gaji ${input.periodStr} - ${input.employeeName}`,
      html: input.payslipHtml,
    });

    return {
      success: true,
      message: `Slip gaji berhasil dikirimkan ke ${email}.`,
    };
  } catch (err: any) {
    logger.error({ err, recipientEmail: input.recipientEmail }, "Failed to send payslip email");
    return {
      success: false,
      message: err?.message || "Gagal mengirim email slip gaji.",
      error: err?.message,
    };
  }
}
