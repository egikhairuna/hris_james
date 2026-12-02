// Data Assembly Service for Reports and Excel Generation
// Direct retrieval and verification from AttendanceDay, Punch, Employee, and ScheduleAssignment.
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { computeAttendanceDay } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { EmployeeReportRecord, ReportDataset, ReportDayData, ReportFilterOptions } from "./types";
import { AttendanceStatus, Prisma } from "@prisma/client";

const defaultShift: ShiftConfig = {
  code: "1",
  name: "Shift 1",
  startTime: "09:00",
  endTime: "18:00",
  workMinutes: 540,
  graceMinutes: 0,
  breakMinutes: 0,
  crossesMidnight: false,
};

// Indonesian standard report weekday abbreviations: SIL, RAB, KAM, JUM, SAB, MIN, SEN
const WEEKDAY_NAMES = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

export async function fetchReportDataset(options: {
  startDate: string;
  endDate: string;
  departmentId?: string;
  employeeIds?: string[];
}): Promise<ReportDataset> {
  const timezone = "Asia/Jakarta";
  const { startDate, endDate } = options;

  // 1. Calculate dates list
  const startObj = new Date(`${startDate}T00:00:00.000Z`);
  const endObj = new Date(`${endDate}T00:00:00.000Z`);

  const daysList: { day: number; dateStr: string; dayName: string }[] = [];
  const curr = new Date(startObj);
  let dayNum = 1;

  while (curr <= endObj) {
    const dateStr = curr.toISOString().slice(0, 10);
    const dayName = WEEKDAY_NAMES[curr.getUTCDay()];
    daysList.push({ day: dayNum, dateStr, dayName });

    curr.setUTCDate(curr.getUTCDate() + 1);
    dayNum++;
  }

  // 2. Query Employees (exclude attendance-exempt staff, order by oldest joinedAt first)
  const empWhere: Prisma.EmployeeWhereInput = {
    status: "ACTIVE",
    isAttendanceExempt: false,
  };

  if (options.departmentId && options.departmentId !== "ALL") {
    empWhere.departmentId = options.departmentId;
  }

  if (options.employeeIds && options.employeeIds.length > 0) {
    empWhere.id = { in: options.employeeIds };
  }

  const employees = await prisma.employee.findMany({
    where: empWhere,
    include: { department: true, pinAliases: true },
    orderBy: [
      { joinedAt: { sort: "asc", nulls: "last" } },
      { employeeNo: "asc" },
      { name: "asc" },
    ],
  });

  const empIds = employees.map((e) => e.id);
  const pinToPrimaryPin = new Map<string, string>();
  for (const emp of employees) {
    pinToPrimaryPin.set(emp.pin, emp.pin);
    for (const a of emp.pinAliases) {
      pinToPrimaryPin.set(a.pin, emp.pin);
    }
  }
  const allEmpPins = Array.from(pinToPrimaryPin.keys());

  // 3. Query Schedule Assignments
  const assignments = await prisma.scheduleAssignment.findMany({
    where: {
      employeeId: { in: empIds },
      date: { gte: startObj, lte: endObj },
    },
    include: { shift: true },
  });

  const assignmentKey = (empId: string, dateStr: string) => `${empId}_${dateStr}`;
  const assignmentMap = new Map(
    assignments.map((a) => [assignmentKey(a.employeeId, a.date.toISOString().slice(0, 10)), a])
  );

  // 4. Query AttendanceDays & Manual Adjustments
  const [attendanceDays, adjustments] = await Promise.all([
    prisma.attendanceDay.findMany({
      where: {
        employeeId: { in: empIds },
        date: { gte: startObj, lte: endObj },
      },
    }),
    prisma.adjustment.findMany({
      where: {
        employeeId: { in: empIds },
        date: { gte: startObj, lte: endObj },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const attKey = (empId: string, dateStr: string) => `${empId}_${dateStr}`;
  const attendanceMap = new Map(
    attendanceDays.map((a) => [attKey(a.employeeId, a.date.toISOString().slice(0, 10)), a])
  );
  const adjustmentStatusMap = new Map<string, string>();
  for (const adj of adjustments) {
    if (adj.field === "status") {
      adjustmentStatusMap.set(attKey(adj.employeeId, adj.date.toISOString().slice(0, 10)), adj.newValue);
    }
  }

  // 5. Query Punches for all employees across date range
  const startUtc = convertDeviceTimeToUtc(`${startDate} 00:00:00`, timezone);
  const endUtc = convertDeviceTimeToUtc(`${endDate} 23:59:59`, timezone);

  const punches = await prisma.punch.findMany({
    where: {
      pin: { in: allEmpPins },
      punchTime: { gte: startUtc, lte: endUtc },
    },
    orderBy: { punchTime: "asc" },
  });

  const punchTimeFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  // Group punches by pin and dateStr
  const punchesMap = new Map<string, string[]>();
  for (const p of punches) {
    const pDateStr = getBusinessDateStr(p.punchTime, timezone);
    const primaryPin = pinToPrimaryPin.get(p.pin) || p.pin;
    const key = `${primaryPin}_${pDateStr}`;
    const list = punchesMap.get(key) || [];
    list.push(punchTimeFormatter.format(p.punchTime));
    punchesMap.set(key, list);
  }

  // 6. Build Employee Records
  const employeeRecords: EmployeeReportRecord[] = employees.map((emp) => {
    let scheduledDays = 0;
    let presentDays = 0;
    let absentDays = 0;
    let lateCount = 0;
    let lateMinutes = 0;
    let earlyLeaveCount = 0;
    let earlyLeaveMinutes = 0;
    let normalWorkMinutes = 0;
    let realWorkMinutes = 0;

    const reportDays: ReportDayData[] = daysList.map((d) => {
      const a = assignmentMap.get(assignmentKey(emp.id, d.dateStr));
      const att = attendanceMap.get(attKey(emp.id, d.dateStr));
      const dayPunches = punchesMap.get(`${emp.pin}_${d.dateStr}`) || [];

      let scheduleCode = "1";
      let shiftName = "Shift 1";
      let isOff = false;

      if (a) {
        if (a.specialCode === 25) {
          scheduleCode = "25";
          shiftName = "Cuti";
          isOff = true;
        } else if (a.specialCode === 26) {
          scheduleCode = "26";
          shiftName = "Keluar";
          isOff = true;
        } else if (a.shift) {
          scheduleCode = String(a.shift.code);
          shiftName = a.shift.name;
        } else if (a.shiftId === null) {
          scheduleCode = "";
          shiftName = "Libur";
          isOff = true;
        }
      }

      if (!isOff) {
        scheduledDays++;
        normalWorkMinutes += 540;
      }

      // If AttendanceDay exists, use it; otherwise compute dynamically
      let firstIn: string | null = null;
      let lastOut: string | null = null;
      let lateMin = 0;
      let earlyLeaveMin = 0;
      let absentMin = isOff ? 0 : 540;
      let workedMin = 0;
      let status = isOff ? "HOLIDAY" : "ABSENT";
      let flags: string[] = [];

      if (att) {
        firstIn = att.firstIn ? punchTimeFormatter.format(att.firstIn) : null;
        lastOut = att.lastOut ? punchTimeFormatter.format(att.lastOut) : null;
        lateMin = att.lateMin;
        earlyLeaveMin = att.earlyLeaveMin;
        absentMin = att.absentMin;
        workedMin = att.workedMin;
        status = att.status;
        flags = [...((att.flags as string[]) || [])];
      } else if (dayPunches.length > 0) {
        // Compute dynamically if not yet precalculated
        const dateUtcList = dayPunches.map((t) =>
          convertDeviceTimeToUtc(`${d.dateStr} ${t.replace(".", ":")}:00`, timezone)
        );
        const comp = computeAttendanceDay({
          employeeId: emp.id,
          dateStr: d.dateStr,
          punches: dateUtcList,
          shift: defaultShift,
          scheduleCode,
        });

        firstIn = comp.firstIn ? punchTimeFormatter.format(comp.firstIn) : null;
        lastOut = comp.lastOut ? punchTimeFormatter.format(comp.lastOut) : null;
        lateMin = comp.lateMin;
        earlyLeaveMin = comp.earlyLeaveMin;
        absentMin = comp.absentMin;
        workedMin = comp.workedMin;
        status = comp.status;
        flags = [...comp.flags];
      }

      const adjStatus = adjustmentStatusMap.get(attKey(emp.id, d.dateStr));
      if (adjStatus && !flags.includes(adjStatus)) {
        flags.push(adjStatus);
      }

      if (status !== AttendanceStatus.ABSENT && status !== "ABSENT") {
        presentDays++;
      } else if (!isOff) {
        absentDays++;
      }

      if (lateMin > 0) {
        lateCount++;
        lateMinutes += lateMin;
      }

      if (earlyLeaveMin > 0) {
        earlyLeaveCount++;
        earlyLeaveMinutes += earlyLeaveMin;
      }

      realWorkMinutes += workedMin;

      const effectivePunches =
        flags.includes("MANUAL_TAP_COMPLETED") && firstIn && lastOut
          ? [firstIn, lastOut]
          : dayPunches;

      return {
        day: d.day,
        dateStr: d.dateStr,
        dayName: d.dayName,
        scheduleCode,
        shiftName,
        firstIn,
        lastOut,
        allPunches: effectivePunches,
        lateMin,
        earlyLeaveMin,
        absentMin,
        workedMin,
        status,
        flags,
      };
    });

    return {
      employee: {
        id: emp.id,
        pin: emp.pin,
        name: emp.name,
        departmentName: emp.department?.name || "JAMES BOOGIE",
      },
      days: reportDays,
      summary: {
        normalWorkMinutes,
        realWorkMinutes,
        lateCount,
        lateMinutes,
        earlyLeaveCount,
        earlyLeaveMinutes,
        absentDays,
        presentDays,
        scheduledDays,
        overtimeWorkdayMinutes: 0,
        overtimeHolidayMinutes: 0,
        keluarDays: 0,
        aflDays: 0,
      },
    };
  });

  return {
    dateRangeStr: `${startDate} ~ ${endDate}`,
    startDate,
    endDate,
    daysList,
    employees: employeeRecords,
    generatedAt: new Date().toISOString().slice(0, 10),
  };
}
