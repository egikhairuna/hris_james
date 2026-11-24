"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AttendanceScheduleService } from "@/server/attendance/schedule";
import { EmployeeStatus, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession, requireRole } from "@/lib/auth-guard";

export async function getSchedulesData(year = 2026, month = 9) {
  await requireSession();
  try {
    // Ensure default Shift 1 exists
    await AttendanceScheduleService.ensureDefaultShift();

    const [shifts, employees, assignments, holidays] = await Promise.all([
      prisma.shift.findMany({
        orderBy: { code: "asc" },
      }),
      prisma.employee.findMany({
        where: { status: EmployeeStatus.ACTIVE },
        orderBy: { name: "asc" },
        include: { department: true },
      }),
      prisma.scheduleAssignment.findMany({
        where: {
          date: {
            gte: new Date(Date.UTC(year, month - 1, 1)),
            lt: new Date(Date.UTC(year, month, 1)),
          },
        },
      }),
      prisma.holiday.findMany({
        where: {
          date: {
            gte: new Date(Date.UTC(year, month - 1, 1)),
            lt: new Date(Date.UTC(year, month, 1)),
          },
        },
      }),
    ]);

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    return {
      shifts: shifts.map((s) => ({
        id: s.id,
        code: String(s.code),
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        workMinutes: s.workMinutes,
        graceMinutes: s.graceMinutes,
        breakMinutes: s.breakDeductionMin,
        crossesMidnight: s.crossesMidnight,
        color: s.color || "#1E3A8A",
      })),
      employees: employees.map((e) => ({
        id: e.id,
        pin: e.pin,
        name: e.name,
        departmentName: e.department?.name || "JAMES BOOGIE",
      })),
      assignments: assignments.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        dateStr: a.date.toISOString().split("T")[0],
        shiftId: a.shiftId,
        specialCode: a.specialCode !== null ? String(a.specialCode) : null,
      })),
      holidays: holidays.map((h) => ({
        id: h.id,
        name: h.name,
        dateStr: h.date.toISOString().split("T")[0],
      })),
      year,
      month,
      daysInMonth,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch schedules data");
    return {
      shifts: [],
      employees: [],
      assignments: [],
      holidays: [],
      year,
      month,
      daysInMonth: 30,
      error: "Gagal memuat data jadwal dan shift.",
    };
  }
}

export async function saveShift(data: {
  id?: string;
  code: string | number;
  name: string;
  startTime: string;
  endTime: string;
  workMinutes: number;
  graceMinutes?: number;
  breakMinutes?: number;
  crossesMidnight?: boolean;
  color?: string;
}) {
  try {
    await requireRole(UserRole.ADMIN, UserRole.HR);
    const codeNum = parseInt(String(data.code), 10);

    if (data.id) {
      await prisma.shift.update({
        where: { id: data.id },
        data: {
          name: data.name.trim(),
          startTime: data.startTime.trim(),
          endTime: data.endTime.trim(),
          workMinutes: Number(data.workMinutes),
          graceMinutes: Number(data.graceMinutes || 0),
          breakDeductionMin: Number(data.breakMinutes || 0),
          crossesMidnight: Boolean(data.crossesMidnight),
          color: data.color || "#1E3A8A",
        },
      });
    } else {
      await prisma.shift.create({
        data: {
          code: codeNum,
          name: data.name.trim(),
          startTime: data.startTime.trim(),
          endTime: data.endTime.trim(),
          workMinutes: Number(data.workMinutes),
          graceMinutes: Number(data.graceMinutes || 0),
          breakDeductionMin: Number(data.breakMinutes || 0),
          crossesMidnight: Boolean(data.crossesMidnight),
          color: data.color || "#1E3A8A",
        },
      });
    }

    revalidatePath("/schedules");
    revalidatePath("/attendance");
    revalidatePath("/");

    return { success: true, error: null };
  } catch (err) {
    logger.error({ err }, "Failed to save shift");
    return { success: false, error: "Gagal menyimpan data shift." };
  }
}

export async function assignScheduleCell(
  employeeId: string,
  dateStr: string,
  code: string // "1", "2", "25", "26", or "" (Libur)
) {
  try {
    await requireRole(UserRole.ADMIN, UserRole.HR);
    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);

    if (!code || code === "LIBUR") {
      // Delete assignment (null = Libur)
      await prisma.scheduleAssignment.deleteMany({
        where: {
          employeeId,
          date: targetDate,
        },
      });
    } else {
      const codeNum = parseInt(code, 10);
      const shift = !isNaN(codeNum)
        ? await prisma.shift.findUnique({ where: { code: codeNum } })
        : null;

      if (shift) {
        await prisma.scheduleAssignment.upsert({
          where: {
            employeeId_date: {
              employeeId,
              date: targetDate,
            },
          },
          create: {
            employeeId,
            date: targetDate,
            shiftId: shift.id,
            specialCode: null,
          },
          update: {
            shiftId: shift.id,
            specialCode: null,
          },
        });
      } else {
        // Special code: 25 (Cuti), 26 (Keluar), etc.
        const specialNum = parseInt(code, 10);
        await prisma.scheduleAssignment.upsert({
          where: {
            employeeId_date: {
              employeeId,
              date: targetDate,
            },
          },
          create: {
            employeeId,
            date: targetDate,
            shiftId: null,
            specialCode: isNaN(specialNum) ? null : specialNum,
          },
          update: {
            shiftId: null,
            specialCode: isNaN(specialNum) ? null : specialNum,
          },
        });
      }
    }

    // Trigger recomputation of AttendanceDay for this employee and date
    await AttendanceScheduleService.recomputeEmployeeDays(employeeId, [targetDate]);

    revalidatePath("/schedules");
    revalidatePath("/attendance");
    revalidatePath("/");

    return { success: true, error: null };
  } catch (err) {
    logger.error({ err, employeeId, dateStr, code }, "Failed to assign schedule cell");
    return { success: false, error: "Gagal memperbarui jadwal kerja." };
  }
}
