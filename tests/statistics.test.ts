import { describe, it, expect } from "vitest";
import { computeAttendanceDay } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";
import { AttendanceStatus } from "@prisma/client";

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

describe("Daily Statistics and Aggregations", () => {
  it("calculates accurate attendance rate and late metrics across employee group", () => {
    // 3 employees:
    // 1 on-time: 08:50, 18:00
    // 1 late: 09:30 (30m late), 18:00
    // 1 absent: 0 punches
    const emp1Punches = [
      convertDeviceTimeToUtc("2026-09-01 08:50:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-01 18:00:00", "Asia/Jakarta"),
    ];
    const emp2Punches = [
      convertDeviceTimeToUtc("2026-09-01 09:30:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-01 18:00:00", "Asia/Jakarta"),
    ];
    const emp3Punches: Date[] = [];

    const res1 = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches: emp1Punches,
      shift: defaultShift,
      scheduleCode: "1",
    });

    const res2 = computeAttendanceDay({
      employeeId: "emp_2",
      dateStr: "2026-09-01",
      punches: emp2Punches,
      shift: defaultShift,
      scheduleCode: "1",
    });

    const res3 = computeAttendanceDay({
      employeeId: "emp_3",
      dateStr: "2026-09-01",
      punches: emp3Punches,
      shift: defaultShift,
      scheduleCode: "1",
    });

    const results = [res1, res2, res3];
    const scheduledCount = 3;
    const presentCount = results.filter((r) => r.status !== AttendanceStatus.ABSENT).length;
    const attendanceRate = Math.round((presentCount / scheduledCount) * 100);

    const lateCount = results.filter((r) => r.lateMin > 0).length;
    const totalLateMinutes = results.reduce((acc, r) => acc + r.lateMin, 0);
    const avgLateMinutes = lateCount > 0 ? Math.round(totalLateMinutes / lateCount) : 0;

    expect(presentCount).toBe(2);
    expect(attendanceRate).toBe(67);
    expect(lateCount).toBe(1);
    expect(totalLateMinutes).toBe(30);
    expect(avgLateMinutes).toBe(30);
  });

  it("identifies incomplete single-punch days needing attention", () => {
    // Single punch at 09:15 (< 13:30) is Masuk without Keluar
    const punches = [convertDeviceTimeToUtc("2026-09-01 09:15:00", "Asia/Jakarta")];
    const res = computeAttendanceDay({
      employeeId: "emp_inc",
      dateStr: "2026-09-01",
      punches,
      shift: defaultShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.INCOMPLETE);
    expect(res.lateMin).toBe(15);
    expect(res.absentMin).toBe(540 - 15);
    expect(res.flags).toContain("INCOMPLETE_NO_OUT");
  });
});
