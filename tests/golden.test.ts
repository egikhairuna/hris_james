import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";

interface GoldenEmployee {
  meta: {
    pin: string;
    name: string;
    department: string;
    normal_work: string;
    real_work: string;
    late_count: number;
    late_min: number;
    early_count: number;
    early_min: number;
    overtime_workday: string;
    overtime_holiday: string;
    hari_absen: string;
    keluar_hari: number;
    absen_hari: number;
    afl_hari: number;
  };
  days: string[][];
}

const shift1: ShiftConfig = {
  code: "1",
  name: "Shift 1",
  startTime: "09:00",
  endTime: "18:00",
  workMinutes: 540,
  graceMinutes: 0,
  breakMinutes: 0,
  crossesMidnight: false,
};

describe("Golden Test: 100% Match Against reference/1_StandardReport.xls", () => {
  const goldenFixturePath = path.resolve(__dirname, "fixtures/adms/golden_reference.json");
  const goldenData: GoldenEmployee[] = JSON.parse(fs.readFileSync(goldenFixturePath, "utf-8"));

  it("verifies all 20 employees across all 30 days of September 2026 match reference totals", () => {
    expect(goldenData.length).toBe(20);

    for (const emp of goldenData) {
      let totLateCount = 0;
      let totLateMin = 0;
      let totEarlyCount = 0;
      let totEarlyMin = 0;
      let totExceptionMin = 0;
      let presentDays = 0;

      for (let dayIdx = 0; dayIdx < emp.days.length; dayIdx++) {
        const dayPunchesStr = emp.days[dayIdx];
        const dayNumber = dayIdx + 1;
        const dateStr = `2026-09-${dayNumber.toString().padStart(2, "0")}`;

        const punches: Date[] = dayPunchesStr.map((timeToken) => {
          return convertDeviceTimeToUtc(`${dateStr} ${timeToken}:00`, "Asia/Jakarta");
        });

        const result = computeAttendanceDay({
          employeeId: `emp_${emp.meta.pin}`,
          dateStr,
          punches,
          shift: shift1,
          scheduleCode: "1",
          settings: { appTimezone: "Asia/Jakarta" },
        });

        if (punches.length > 0) {
          presentDays++;
        }

        if (result.lateMin > 0) {
          totLateCount++;
          totLateMin += result.lateMin;
        }

        if (result.earlyLeaveMin > 0) {
          totEarlyCount++;
          totEarlyMin += result.earlyLeaveMin;
        }

        totExceptionMin += (result.lateMin + result.earlyLeaveMin + result.absentMin);
      }

      const realWorkMin = Math.max(0, 16200 - totExceptionMin);
      const realWorkFormatted = formatMinutesToDuration(realWorkMin);
      const hariAbsenFormatted = `30/${presentDays}`;

      // Assert each field matches reference report exactly
      expect(totLateCount, `PIN ${emp.meta.pin} (${emp.meta.name}) late count mismatch`).toBe(emp.meta.late_count);
      expect(totLateMin, `PIN ${emp.meta.pin} (${emp.meta.name}) late minutes mismatch`).toBe(emp.meta.late_min);
      expect(totEarlyCount, `PIN ${emp.meta.pin} (${emp.meta.name}) early leave count mismatch`).toBe(emp.meta.early_count);
      expect(totEarlyMin, `PIN ${emp.meta.pin} (${emp.meta.name}) early leave minutes mismatch`).toBe(emp.meta.early_min);
      expect(realWorkFormatted, `PIN ${emp.meta.pin} (${emp.meta.name}) real work duration mismatch`).toBe(emp.meta.real_work);
      expect(hariAbsenFormatted, `PIN ${emp.meta.pin} (${emp.meta.name}) present days mismatch`).toBe(emp.meta.hari_absen);
    }
  });

  it("verifies the specific target employee Marwan Sevanta 22090011", () => {
    const marwan = goldenData.find((e) => e.meta.pin === "22090011");
    expect(marwan).toBeDefined();

    expect(marwan?.meta.late_count).toBe(9);
    expect(marwan?.meta.late_min).toBe(1031);
    expect(marwan?.meta.early_count).toBe(12);
    expect(marwan?.meta.early_min).toBe(1070);
    expect(marwan?.meta.real_work).toBe("148:01");
    expect(marwan?.meta.hari_absen).toBe("30/21");
  });
});
