import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { buildExcelJsWorkbook } from "@/server/reports/exceljs-generator";
import { buildSheetJsBiff8Buffer } from "@/server/reports/sheetjs-generator";
import { ReportDataset, EmployeeReportRecord } from "@/server/reports/types";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";
import { ShiftConfig } from "@/server/attendance/types";
import { consumeRateLimit } from "@/lib/rate-limit";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";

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

const WEEKDAY_NAMES = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

function buildGoldenDataset(): ReportDataset {
  const goldenFixturePath = path.resolve(__dirname, "fixtures/adms/golden_reference.json");
  const goldenData: GoldenEmployee[] = JSON.parse(fs.readFileSync(goldenFixturePath, "utf-8"));

  const daysList = Array.from({ length: 30 }, (_, i) => {
    const day = i + 1;
    const dateStr = `2026-09-${String(day).padStart(2, "0")}`;
    const dObj = new Date(`${dateStr}T00:00:00.000Z`);
    return {
      day,
      dateStr,
      dayName: WEEKDAY_NAMES[dObj.getUTCDay()],
    };
  });

  const employees: EmployeeReportRecord[] = goldenData.map((emp) => {
    let totLateCount = 0;
    let totLateMin = 0;
    let totEarlyCount = 0;
    let totEarlyMin = 0;
    let totExceptionMin = 0;
    let presentDays = 0;

    const reportDays = daysList.map((d, dayIdx) => {
      const dayPunchesStr = emp.days[dayIdx] || [];
      const punches: Date[] = dayPunchesStr.map((timeToken) =>
        convertDeviceTimeToUtc(`${d.dateStr} ${timeToken}:00`, "Asia/Jakarta")
      );

      const comp = computeAttendanceDay({
        employeeId: `emp_${emp.meta.pin}`,
        dateStr: d.dateStr,
        punches,
        shift: shift1,
        scheduleCode: "1",
        settings: { appTimezone: "Asia/Jakarta" },
      });

      if (punches.length > 0) {
        presentDays++;
      }
      if (comp.lateMin > 0) {
        totLateCount++;
        totLateMin += comp.lateMin;
      }
      if (comp.earlyLeaveMin > 0) {
        totEarlyCount++;
        totEarlyMin += comp.earlyLeaveMin;
      }

      totExceptionMin += comp.lateMin + comp.earlyLeaveMin + comp.absentMin;

      return {
        day: d.day,
        dateStr: d.dateStr,
        dayName: d.dayName,
        scheduleCode: "1",
        shiftName: "Shift 1",
        firstIn: comp.firstIn ? dayPunchesStr[0] : null,
        lastOut: comp.lastOut ? dayPunchesStr[dayPunchesStr.length - 1] : null,
        allPunches: dayPunchesStr,
        lateMin: comp.lateMin,
        earlyLeaveMin: comp.earlyLeaveMin,
        absentMin: comp.absentMin,
        workedMin: comp.workedMin,
        status: comp.status,
        flags: comp.flags,
      };
    });

    const realWorkMin = Math.max(0, 16200 - totExceptionMin);

    return {
      employee: {
        id: `emp_${emp.meta.pin}`,
        pin: emp.meta.pin,
        name: emp.meta.name,
        departmentName: emp.meta.department,
      },
      days: reportDays,
      summary: {
        normalWorkMinutes: 16200,
        realWorkMinutes: realWorkMin,
        lateCount: totLateCount,
        lateMinutes: totLateMin,
        earlyLeaveCount: totEarlyCount,
        earlyLeaveMinutes: totEarlyMin,
        absentDays: 30 - presentDays,
        presentDays,
        scheduledDays: 30,
        overtimeWorkdayMinutes: 0,
        overtimeHolidayMinutes: 0,
        keluarDays: 0,
        aflDays: 0,
      },
    };
  });

  return {
    dateRangeStr: "2026-09-01 ~ 2026-09-30",
    startDate: "2026-09-01",
    endDate: "2026-09-30",
    daysList,
    employees,
    generatedAt: "2026-09-30",
  };
}

describe("Excel Export Generators (XLSX and XLS BIFF8)", () => {
  const goldenDataset = buildGoldenDataset();

  it("generates exactly 11 sheets in XLSX matching golden reference specification", async () => {
    const wb = await buildExcelJsWorkbook(goldenDataset);
    const raw = await wb.xlsx.writeBuffer();
    const buffer = Buffer.from(raw);

    expect(buffer.length).toBeGreaterThan(10000);

    // Re-read workbook to inspect sheets
    const readWb = new ExcelJS.Workbook();
    await readWb.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheetNames = readWb.worksheets.map((s) => s.name);
    // 4 standard sheets + 7 kartu laporan sheets (20 employees / 3 per sheet) = 11 sheets
    expect(sheetNames.length).toBe(11);
    expect(sheetNames[0]).toBe("Jadwal Info");
    expect(sheetNames[1]).toBe("Stat. Absen");
    expect(sheetNames[2]).toBe("Lap. Log Absen");
    expect(sheetNames[3]).toBe("Exception Stat.");

    // Inspect Stat. Absen sheet numbers for all 20 employees
    const statSheet = readWb.getWorksheet("Stat. Absen")!;
    expect(statSheet.getCell("A1").value).toBe("Lap. Statistik Absensi");
    expect(statSheet.getCell("B2").value).toBe("2026-09-01 ~ 2026-09-30");

    const goldenFixturePath = path.resolve(__dirname, "fixtures/adms/golden_reference.json");
    const goldenData: GoldenEmployee[] = JSON.parse(fs.readFileSync(goldenFixturePath, "utf-8"));

    goldenData.forEach((emp, idx) => {
      const rowNum = 5 + idx; // Data begins at row 5
      const row = statSheet.getRow(rowNum);

      expect(row.getCell(1).value, `Row ${rowNum} PIN mismatch`).toBe(emp.meta.pin);
      expect(row.getCell(2).value, `Row ${rowNum} Name mismatch`).toBe(emp.meta.name);
      expect(row.getCell(3).value, `Row ${rowNum} Dept mismatch`).toBe(emp.meta.department);
      expect(row.getCell(4).value, `PIN ${emp.meta.pin} Normal Work mismatch`).toBe(emp.meta.normal_work);
      expect(row.getCell(5).value, `PIN ${emp.meta.pin} Real Work mismatch`).toBe(emp.meta.real_work);
      expect(row.getCell(6).value, `PIN ${emp.meta.pin} Late Count mismatch`).toBe(emp.meta.late_count);
      expect(row.getCell(7).value, `PIN ${emp.meta.pin} Late Min mismatch`).toBe(emp.meta.late_min);
      expect(row.getCell(8).value, `PIN ${emp.meta.pin} Early Count mismatch`).toBe(emp.meta.early_count);
      expect(row.getCell(9).value, `PIN ${emp.meta.pin} Early Min mismatch`).toBe(emp.meta.early_min);
      expect(row.getCell(12).value, `PIN ${emp.meta.pin} Hari Absen mismatch`).toBe(emp.meta.hari_absen);
      expect(row.getCell(14).value, `PIN ${emp.meta.pin} Absen Hari mismatch`).toBe(emp.meta.absen_hari);
    });
  });

  it("generates exactly 11 sheets in BIFF8 XLS matching golden reference numbers", () => {
    const biff8Buffer = buildSheetJsBiff8Buffer(goldenDataset);
    expect(biff8Buffer.length).toBeGreaterThan(10000);

    const readWb = XLSX.read(biff8Buffer, { type: "buffer" });
    expect(readWb.SheetNames.length).toBe(11);
    expect(readWb.SheetNames[0]).toBe("Jadwal Info");
    expect(readWb.SheetNames[1]).toBe("Stat. Absen");
    expect(readWb.SheetNames[2]).toBe("Lap. Log Absen");
    expect(readWb.SheetNames[3]).toBe("Exception Stat.");

    const statSheet = readWb.Sheets["Stat. Absen"];
    const jsonRows = XLSX.utils.sheet_to_json(statSheet, { header: 1 }) as unknown[][];

    const goldenFixturePath = path.resolve(__dirname, "fixtures/adms/golden_reference.json");
    const goldenData: GoldenEmployee[] = JSON.parse(fs.readFileSync(goldenFixturePath, "utf-8"));

    goldenData.forEach((emp, idx) => {
      const empRow = jsonRows[4 + idx]; // Row index 4 is first employee
      expect(empRow[0], `BIFF8 Row ${idx} PIN mismatch`).toBe(emp.meta.pin);
      expect(empRow[1], `BIFF8 Row ${idx} Name mismatch`).toBe(emp.meta.name);
      expect(empRow[3], `BIFF8 PIN ${emp.meta.pin} Normal Work mismatch`).toBe(emp.meta.normal_work);
      expect(empRow[4], `BIFF8 PIN ${emp.meta.pin} Real Work mismatch`).toBe(emp.meta.real_work);
      expect(empRow[5], `BIFF8 PIN ${emp.meta.pin} Late Count mismatch`).toBe(emp.meta.late_count);
      expect(empRow[6], `BIFF8 PIN ${emp.meta.pin} Late Min mismatch`).toBe(emp.meta.late_min);
      expect(empRow[7], `BIFF8 PIN ${emp.meta.pin} Early Count mismatch`).toBe(emp.meta.early_count);
      expect(empRow[8], `BIFF8 PIN ${emp.meta.pin} Early Min mismatch`).toBe(emp.meta.early_min);
      expect(empRow[11], `BIFF8 PIN ${emp.meta.pin} Hari Absen mismatch`).toBe(emp.meta.hari_absen);
      expect(empRow[13], `BIFF8 PIN ${emp.meta.pin} Absen Hari mismatch`).toBe(emp.meta.absen_hari);
    });
  });

  it("enforces export sliding window rate limiting (5 per minute)", () => {
    const testKey = `test_rate_limit_${Date.now()}`;

    // First 5 requests must succeed
    for (let i = 1; i <= 5; i++) {
      const res = consumeRateLimit(testKey, 5, 60000);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(5 - i);
    }

    // 6th request must be rejected
    const blocked = consumeRateLimit(testKey, 5, 60000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });
});
