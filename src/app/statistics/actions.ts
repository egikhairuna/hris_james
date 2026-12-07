"use server";

// Server Actions for Daily Statistics
// Computes attendance rate, late/early summaries, department breakdowns, and 30-day trends.
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { computeAttendanceDay } from "@/server/attendance/engine";
import { fetchReportDataset } from "@/server/reports/data";
import { ReportDataset } from "@/server/reports/types";
import { AttendanceStatus } from "@prisma/client";
import { requireSession } from "@/lib/auth-guard";

export interface IncompleteItem {
  employeeId: string;
  pin: string;
  name: string;
  department: string;
  tapTime: string;
  missingType: "KELUAR" | "MASUK";
}

export interface AbsentItem {
  pin: string;
  name: string;
  department: string;
}

export interface TopLateItem {
  pin: string;
  name: string;
  department: string;
  lateCount: number;
  totalLateMinutes: number;
}

export interface DepartmentStat {
  name: string;
  scheduled: number;
  present: number;
  late: number;
  absent: number;
  rate: number;
}

export interface TrendDay {
  date: string;
  label: string;
  scheduled: number;
  present: number;
  late: number;
  rate: number;
}

export interface DailyStatisticsData {
  selectedDate: string;
  scheduledCount: number;
  presentCount: number;
  attendanceRate: number;
  lateCount: number;
  avgLateMinutes: number;
  earlyLeaveCount: number;
  avgEarlyMinutes: number;
  incompleteCount: number;
  incompleteList: IncompleteItem[];
  absentList: AbsentItem[];
  departmentBreakdown: DepartmentStat[];
  topLateEmployees: TopLateItem[];
  trend30Days: TrendDay[];
  monthlyMatrix: ReportDataset | null;
  error: string | null;
}

export async function getDailyStatisticsData(
  targetDateStr?: string
): Promise<DailyStatisticsData> {
  await connection();
  await requireSession();

  const timezone = "Asia/Jakarta";
  const selectedDate = targetDateStr || getBusinessDateStr(new Date(), timezone);

  const fallbackData: DailyStatisticsData = {
    selectedDate,
    scheduledCount: 0,
    presentCount: 0,
    attendanceRate: 0,
    lateCount: 0,
    avgLateMinutes: 0,
    earlyLeaveCount: 0,
    avgEarlyMinutes: 0,
    incompleteCount: 0,
    incompleteList: [],
    absentList: [],
    departmentBreakdown: [],
    topLateEmployees: [],
    trend30Days: [],
    monthlyMatrix: null,
    error: null,
  };

  try {
    // 1. Fetch active employees with department & pin aliases (exclude attendance-exempt staff)
    const employees = await prisma.employee.findMany({
      where: { status: "ACTIVE", isAttendanceExempt: false },
      include: {
        department: true,
        pinAliases: { select: { pin: true } },
      },
      orderBy: { pin: "asc" },
    });

    if (employees.length === 0) {
      return fallbackData;
    }

    // 2. Fetch assignments, materialized attendanceDay rows, holiday, punches, and monthly matrix
    const dateObj = new Date(`${selectedDate}T00:00:00.000Z`);
    const startUtc = convertDeviceTimeToUtc(`${selectedDate} 00:00:00`, timezone);
    const endUtc = convertDeviceTimeToUtc(`${selectedDate} 23:59:59`, timezone);

    const [mYear, mMonth] = selectedDate.split("-").map(Number);
    const daysInSelectedMonth = new Date(Date.UTC(mYear, mMonth, 0)).getUTCDate();
    const monthStartStr = `${mYear}-${String(mMonth).padStart(2, "0")}-01`;
    const monthEndStr = `${mYear}-${String(mMonth).padStart(2, "0")}-${String(daysInSelectedMonth).padStart(2, "0")}`;

    const [assignments, attendanceDayRows, holidayRow, dayPunches, monthlyMatrix] = await Promise.all([
      prisma.scheduleAssignment.findMany({
        where: { date: dateObj },
        include: { shift: true },
      }),
      prisma.attendanceDay.findMany({
        where: { date: dateObj },
      }),
      prisma.holiday.findFirst({
        where: { date: dateObj },
        select: { id: true, name: true },
      }),
      prisma.punch.findMany({
        where: {
          punchTime: {
            gte: startUtc,
            lte: endUtc,
          },
        },
        orderBy: { punchTime: "asc" },
      }),
      fetchReportDataset({
        startDate: monthStartStr,
        endDate: monthEndStr,
        departmentId: "ALL",
      }),
    ]);

    const assignmentMap = new Map(assignments.map((a) => [a.employeeId, a]));
    const attendanceMap = new Map(attendanceDayRows.map((ad) => [ad.employeeId, ad]));

    const punchesByPin = new Map<string, Date[]>();
    for (const p of dayPunches) {
      const list = punchesByPin.get(p.pin) || [];
      list.push(new Date(p.punchTime));
      punchesByPin.set(p.pin, list);
    }

    // 4. Compute metrics for each employee on selected date
    let scheduledCount = 0;
    let presentCount = 0;
    let lateCount = 0;
    let totalLateMin = 0;
    let earlyLeaveCount = 0;
    let totalEarlyMin = 0;
    let incompleteCount = 0;

    const incompleteList: IncompleteItem[] = [];
    const absentList: AbsentItem[] = [];
    const deptMap = new Map<
      string,
      { scheduled: number; present: number; late: number; absent: number }
    >();

    const timeFormatter = new Intl.DateTimeFormat("id-ID", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    for (const emp of employees) {
      const deptName = emp.department?.name || "JAMES BOOGIE";
      const deptEntry = deptMap.get(deptName) || {
        scheduled: 0,
        present: 0,
        late: 0,
        absent: 0,
      };

      const assignment = assignmentMap.get(emp.id);
      const att = attendanceMap.get(emp.id);

      const empPins = [emp.pin, ...emp.pinAliases.map((a) => a.pin)];
      const punches = empPins
        .flatMap((pin) => punchesByPin.get(pin) || [])
        .sort((a, b) => a.getTime() - b.getTime());

      const isOffOrLeave =
        !att?.firstIn &&
        punches.length === 0 &&
        ((assignment &&
          (assignment.specialCode === 25 ||
            assignment.specialCode === 26 ||
            assignment.shiftId === null)) ||
          Boolean(holidayRow) ||
          att?.status === AttendanceStatus.HOLIDAY ||
          att?.status === AttendanceStatus.LEAVE);

      if (isOffOrLeave) {
        continue;
      }

      scheduledCount++;
      deptEntry.scheduled++;

      // Prefer materialized AttendanceDay; fallback to engine with flexible rule (shift: null)
      const fallbackComputed =
        !att && punches.length > 0
          ? computeAttendanceDay({
              employeeId: emp.id,
              dateStr: selectedDate,
              punches,
              shift: null,
              scheduleCode: "1",
            })
          : null;

      const status = att?.status ?? fallbackComputed?.status ?? AttendanceStatus.ABSENT;
      const lateMin = att ? att.lateMin : (fallbackComputed?.lateMin ?? 0);
      const earlyLeaveMin = att ? att.earlyLeaveMin : (fallbackComputed?.earlyLeaveMin ?? 0);

      const isPresent =
        Boolean(att?.firstIn) ||
        status === AttendanceStatus.PRESENT ||
        status === AttendanceStatus.LATE ||
        status === AttendanceStatus.EARLY_LEAVE ||
        status === AttendanceStatus.LATE_AND_EARLY ||
        status === AttendanceStatus.INCOMPLETE;

      if (isPresent) {
        presentCount++;
        deptEntry.present++;
      } else {
        absentList.push({
          pin: emp.pin,
          name: emp.name,
          department: deptName,
        });
        deptEntry.absent++;
      }

      if (lateMin > 0) {
        lateCount++;
        totalLateMin += lateMin;
        deptEntry.late++;
      }

      if (earlyLeaveMin > 0) {
        earlyLeaveCount++;
        totalEarlyMin += earlyLeaveMin;
      }

      const isCompletedTap = Boolean(att?.firstIn && att?.lastOut);
      if (!isCompletedTap && (status === AttendanceStatus.INCOMPLETE || punches.length === 1)) {
        incompleteCount++;
        const singlePunch = punches[0] || att?.firstIn || att?.lastOut || null;
        const tapFormatted = singlePunch ? timeFormatter.format(singlePunch) : "N/A";

        // If punch on or before 14:00, it is Masuk without Keluar (missing Keluar)
        const hourNum = singlePunch
          ? parseInt(
              new Intl.DateTimeFormat("en-US", {
                timeZone: timezone,
                hour: "numeric",
                hour12: false,
              }).format(singlePunch),
              10
            )
          : 9;
        const missingType = hourNum <= 14 ? "KELUAR" : "MASUK";

        incompleteList.push({
          employeeId: emp.id,
          pin: emp.pin,
          name: emp.name,
          department: deptName,
          tapTime: tapFormatted,
          missingType,
        });
      }

      deptMap.set(deptName, deptEntry);
    }

    const attendanceRate =
      scheduledCount > 0 ? Math.round((presentCount / scheduledCount) * 100) : 0;
    const avgLateMinutes = lateCount > 0 ? Math.round(totalLateMin / lateCount) : 0;
    const avgEarlyMinutes =
      earlyLeaveCount > 0 ? Math.round(totalEarlyMin / earlyLeaveCount) : 0;

    // 5. Department Breakdown List
    const departmentBreakdown: DepartmentStat[] = Array.from(deptMap.entries()).map(
      ([name, d]) => ({
        name,
        scheduled: d.scheduled,
        present: d.present,
        late: d.late,
        absent: d.absent,
        rate: d.scheduled > 0 ? Math.round((d.present / d.scheduled) * 100) : 0,
      })
    );

    // 6. 30-Day Attendance Trend & Top Late Employees
    // Calculate 30 days window up to selectedDate
    const [selYear, selMonth, selDay] = selectedDate.split("-").map(Number);
    const selectedUtcTime = Date.UTC(selYear, selMonth - 1, selDay);

    const trend30Days: TrendDay[] = [];
    const empLateStats = new Map<
      string,
      { pin: string; name: string; department: string; count: number; minutes: number }
    >();

    for (const emp of employees) {
      empLateStats.set(emp.pin, {
        pin: emp.pin,
        name: emp.name,
        department: emp.department?.name || "JAMES BOOGIE",
        count: 0,
        minutes: 0,
      });
    }

    // Query AttendanceDay records for the 30-day window
    const windowStartUtc = new Date(selectedUtcTime - 29 * 24 * 60 * 60 * 1000);
    const windowEndUtc = new Date(selectedUtcTime + 24 * 60 * 60 * 1000 - 1);

    const pastRecords = await prisma.attendanceDay.findMany({
      where: {
        date: {
          gte: windowStartUtc,
          lte: windowEndUtc,
        },
      },
      include: {
        employee: {
          include: { department: true },
        },
      },
    });

    // Group past records by date string
    const recordsByDate = new Map<string, typeof pastRecords>();
    for (const rec of pastRecords) {
      const recDateStr = getBusinessDateStr(rec.date, "UTC");
      const list = recordsByDate.get(recDateStr) || [];
      list.push(rec);
      recordsByDate.set(recDateStr, list);

      // Accumulate employee late totals
      if (rec.lateMin > 0) {
        const empStat = empLateStats.get(rec.employee.pin);
        if (empStat) {
          empStat.count += 1;
          empStat.minutes += rec.lateMin;
        }
      }
    }

    // Build 30-day timeline
    for (let i = 29; i >= 0; i--) {
      const dayTime = selectedUtcTime - i * 24 * 60 * 60 * 1000;
      const dObj = new Date(dayTime);
      const dStr = getBusinessDateStr(dObj, "UTC");
      const label = `${String(dObj.getUTCDate()).padStart(2, "0")}/${String(
        dObj.getUTCMonth() + 1
      ).padStart(2, "0")}`;

      const dayRecs = recordsByDate.get(dStr) || [];
      let dScheduled = 0;
      let dPresent = 0;
      let dLate = 0;

      if (dayRecs.length > 0) {
        dScheduled = dayRecs.length;
        dPresent = dayRecs.filter((r) => r.status !== AttendanceStatus.ABSENT).length;
        dLate = dayRecs.filter((r) => r.lateMin > 0).length;
      } else if (dStr === selectedDate) {
        dScheduled = scheduledCount;
        dPresent = presentCount;
        dLate = lateCount;
      }

      const dRate = dScheduled > 0 ? Math.round((dPresent / dScheduled) * 100) : 0;

      trend30Days.push({
        date: dStr,
        label,
        scheduled: dScheduled,
        present: dPresent,
        late: dLate,
        rate: dRate,
      });
    }

    // Top late employees (sorted by count desc, then minutes desc)
    const topLateEmployees: TopLateItem[] = Array.from(empLateStats.values())
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count || b.minutes - a.minutes)
      .slice(0, 5)
      .map((e) => ({
        pin: e.pin,
        name: e.name,
        department: e.department,
        lateCount: e.count,
        totalLateMinutes: e.minutes,
      }));

    return {
      selectedDate,
      scheduledCount,
      presentCount,
      attendanceRate,
      lateCount,
      avgLateMinutes,
      earlyLeaveCount,
      avgEarlyMinutes,
      incompleteCount,
      incompleteList,
      absentList,
      departmentBreakdown,
      topLateEmployees,
      trend30Days,
      monthlyMatrix,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Error computing daily statistics");
    return {
      ...fallbackData,
      error: "Gagal memproses statistik harian.",
    };
  }
}
