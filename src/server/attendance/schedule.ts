// Shift and Schedule Service
// Governing Rule: R-02 (no em dashes)

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { computeAttendanceDay } from "./engine";
import { ShiftConfig } from "./types";
import { getBusinessDateStr } from "../adms/date-utils";

export class AttendanceScheduleService {
  /**
   * Ensures default Shift 1 (09:00 to 18:00, 540 min) exists.
   */
  static async ensureDefaultShift(): Promise<ShiftConfig> {
    const existing = await prisma.shift.findUnique({
      where: { code: 1 },
    });

    if (existing) {
      return {
        id: existing.id,
        code: existing.code,
        name: "Jam Kerja Fleksibel (8 Jam)",
        startTime: "08:00",
        endTime: "21:00",
        workMinutes: 480,
        graceMinutes: 15,
        breakMinutes: 0,
        crossesMidnight: false,
        color: existing.color || "#1E3A8A",
        isFlatRule: true,
      };
    }

    const created = await prisma.shift.create({
      data: {
        code: 1,
        name: "Jam Kerja Fleksibel (8 Jam)",
        startTime: "08:00",
        endTime: "21:00",
        workMinutes: 480,
        graceMinutes: 15,
        breakDeductionMin: 0,
        crossesMidnight: false,
        color: "#1E3A8A",
      },
    });

    logger.info({ id: created.id }, "Seeded default flat shift (08:00 - 21:00, 480 min)");

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      startTime: created.startTime,
      endTime: created.endTime,
      workMinutes: created.workMinutes,
      graceMinutes: created.graceMinutes,
      breakMinutes: created.breakDeductionMin,
      crossesMidnight: created.crossesMidnight,
      color: created.color || "#1E3A8A",
      isFlatRule: true,
    };
  }

  /**
   * Recomputes AttendanceDay records for a specific employee across a date range.
   */
  static async recomputeEmployeeDays(
    employeeId: string,
    dates: Date[],
    timezone = "Asia/Jakarta"
  ): Promise<number> {
    const defaultShift = await this.ensureDefaultShift();

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        scheduleAssignments: true,
        adjustments: true,
        pinAliases: true,
      },
    });

    if (!employee) {
      throw new Error(`Employee ${employeeId} not found`);
    }

    // Retrieve all punches for this employee PIN and any aliases
    const allPins = [employee.pin, ...(employee.pinAliases?.map((a) => a.pin) ?? [])];
    const punches = await prisma.punch.findMany({
      where: { pin: { in: allPins } },
      orderBy: { punchTime: "asc" },
    });

    // Group punches by business date string ("YYYY-MM-DD")
    const punchesByDate: Record<string, Date[]> = {};
    for (const p of punches) {
      const dStr = getBusinessDateStr(p.punchTime, timezone);
      if (!punchesByDate[dStr]) {
        punchesByDate[dStr] = [];
      }
      punchesByDate[dStr].push(p.punchTime);
    }

    let computedCount = 0;

    for (const targetDate of dates) {
      const dateStr = getBusinessDateStr(targetDate, timezone);
      const dayPunches = punchesByDate[dateStr] || [];

      // Find schedule assignment for this date
      const assignment = employee.scheduleAssignments.find(
        (a) => getBusinessDateStr(a.date, timezone) === dateStr
      );

      // Default to Shift 1 on weekdays (Senin - Jumat) and LIBUR on weekends (Sabtu - Minggu)
      const targetDayOfWeek = new Date(`${dateStr}T00:00:00.000Z`).getUTCDay(); // 0 = Sun, 6 = Sat
      const isWeekend = targetDayOfWeek === 0 || targetDayOfWeek === 6;
      const defaultScheduleCode = isWeekend ? "LIBUR" : 1;
      const scheduleCode = assignment ? (assignment.specialCode !== null ? assignment.specialCode : 1) : defaultScheduleCode;

      // Find adjustments for this date
      const dayAdjustments = employee.adjustments
        .filter((adj) => getBusinessDateStr(adj.date, timezone) === dateStr)
        .map((adj) => ({
          field: adj.field,
          value: adj.newValue,
          reason: adj.reason,
        }));

      const computed = computeAttendanceDay({
        employeeId,
        dateStr,
        punches: dayPunches,
        shift: defaultShift,
        scheduleCode,
        adjustments: dayAdjustments,
        settings: { appTimezone: timezone },
      });

      const dateUtcZero = new Date(`${dateStr}T00:00:00.000Z`);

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
          shiftSnapshot: computed.shiftSnapshot as unknown as Prisma.InputJsonValue,
          firstIn: computed.firstIn,
          lastOut: computed.lastOut,
          lateMin: computed.lateMin,
          earlyLeaveMin: computed.earlyLeaveMin,
          absentMin: computed.absentMin,
          workedMin: computed.workedMin,
          overtimeMin: computed.overtimeMin,
          status: computed.status,
          flags: computed.flags,
          rawPunchCount: dayPunches.length,
        },
        update: {
          shiftSnapshot: computed.shiftSnapshot as unknown as Prisma.InputJsonValue,
          firstIn: computed.firstIn,
          lastOut: computed.lastOut,
          lateMin: computed.lateMin,
          earlyLeaveMin: computed.earlyLeaveMin,
          absentMin: computed.absentMin,
          workedMin: computed.workedMin,
          overtimeMin: computed.overtimeMin,
          status: computed.status,
          flags: computed.flags,
          rawPunchCount: dayPunches.length,
          computedAt: new Date(),
        },
      });

      computedCount++;
    }

    return computedCount;
  }
}

export const ScheduleService = AttendanceScheduleService;
export type ScheduleService = AttendanceScheduleService;
