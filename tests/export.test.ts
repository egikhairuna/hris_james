import { describe, it, expect } from "vitest";
import { buildExcelJsWorkbook } from "@/server/reports/exceljs-generator";
import { buildSheetJsBiff8Buffer } from "@/server/reports/sheetjs-generator";
import { ReportDataset } from "@/server/reports/types";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";

const sampleDataset: ReportDataset = {
  dateRangeStr: "2026-09-01 ~ 2026-09-30",
  startDate: "2026-09-01",
  endDate: "2026-09-30",
  daysList: Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    dateStr: `2026-09-${String(i + 1).padStart(2, "0")}`,
    dayName: ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"][i % 7],
  })),
  employees: [
    {
      employee: {
        id: "emp_marwan",
        pin: "22090011",
        name: "Marwan Sevanta",
        departmentName: "JAMES BOOGIE",
      },
      days: Array.from({ length: 30 }, (_, i) => ({
        day: i + 1,
        dateStr: `2026-09-${String(i + 1).padStart(2, "0")}`,
        dayName: ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"][i % 7],
        scheduleCode: "1",
        shiftName: "Shift 1",
        firstIn: i < 21 ? "08:55" : null,
        lastOut: i < 21 ? "18:05" : null,
        allPunches: i < 21 ? ["08:55", "18:05"] : [],
        lateMin: i === 0 ? 59 : 0,
        earlyLeaveMin: i === 1 ? 95 : 0,
        absentMin: i >= 21 ? 540 : 0,
        workedMin: i < 21 ? 550 : 0,
        status: i < 21 ? "PRESENT" : "ABSENT",
        flags: [],
      })),
      summary: {
        normalWorkMinutes: 16200, // 270:00
        realWorkMinutes: 8881, // 148:01
        lateCount: 9,
        lateMinutes: 1031,
        earlyLeaveCount: 12,
        earlyLeaveMinutes: 1070,
        absentDays: 9,
        presentDays: 21,
        scheduledDays: 30,
        overtimeWorkdayMinutes: 0,
        overtimeHolidayMinutes: 0,
        keluarDays: 0,
        aflDays: 0,
      },
    },
  ],
  generatedAt: "2026-09-30",
};

describe("Excel Export Generators (XLSX and XLS BIFF8)", () => {
  it("generates valid XLSX with ExcelJS and verifies exact numbers on re-read", async () => {
    const wb = await buildExcelJsWorkbook(sampleDataset);
    const raw = await wb.xlsx.writeBuffer();
    const buffer = Buffer.from(raw);

    expect(buffer.length).toBeGreaterThan(1000);

    // Re-read workbook to verify structure and numbers
    const readWb = new ExcelJS.Workbook();
    await readWb.xlsx.load(buffer as any);

    const sheetNames = readWb.worksheets.map((s) => s.name);
    expect(sheetNames).toContain("Jadwal Info");
    expect(sheetNames).toContain("Stat. Absen");
    expect(sheetNames).toContain("Lap. Log Absen");
    expect(sheetNames).toContain("Exception Stat.");
    expect(sheetNames).toContain("22090011");

    // Inspect Stat. Absen sheet numbers
    const statSheet = readWb.getWorksheet("Stat. Absen")!;
    expect(statSheet.getCell("A1").value).toBe("Lap. Statistik Absensi");
    expect(statSheet.getCell("B2").value).toBe("2026-09-01 ~ 2026-09-30");

    // Row 5 is employee row
    const row5 = statSheet.getRow(5);
    expect(row5.getCell(1).value).toBe("22090011");
    expect(row5.getCell(2).value).toBe("Marwan Sevanta");
    expect(row5.getCell(3).value).toBe("JAMES BOOGIE");
    expect(row5.getCell(4).value).toBe("270:00"); // Jam Kerja Normal
    expect(row5.getCell(5).value).toBe("148:01"); // Jam Kerja Real
    expect(row5.getCell(6).value).toBe(9); // Terlambat Kali
    expect(row5.getCell(7).value).toBe(1031); // Terlambat Min
    expect(row5.getCell(8).value).toBe(12); // Pulang Awal Kali
    expect(row5.getCell(9).value).toBe(1070); // Pulang Awal Min
    expect(row5.getCell(12).value).toBe("30/21"); // Hari Absen
    expect(row5.getCell(14).value).toBe(9); // Absen Hari
  });

  it("generates valid BIFF8 XLS with SheetJS and verifies identical data", () => {
    const biff8Buffer = buildSheetJsBiff8Buffer(sampleDataset);
    expect(biff8Buffer.length).toBeGreaterThan(1000);

    // Re-read with SheetJS
    const readWb = XLSX.read(biff8Buffer, { type: "buffer" });
    expect(readWb.SheetNames).toContain("Jadwal Info");
    expect(readWb.SheetNames).toContain("Stat. Absen");
    expect(readWb.SheetNames).toContain("Lap. Log Absen");
    expect(readWb.SheetNames).toContain("Exception Stat.");

    const statSheet = readWb.Sheets["Stat. Absen"];
    const jsonRows = XLSX.utils.sheet_to_json(statSheet, { header: 1 }) as any[][];

    // Verify row 4 (0-indexed) has employee values
    const empRow = jsonRows[4];
    expect(empRow[0]).toBe("22090011");
    expect(empRow[1]).toBe("Marwan Sevanta");
    expect(empRow[3]).toBe("270:00");
    expect(empRow[4]).toBe("148:01");
    expect(empRow[5]).toBe(9);
    expect(empRow[6]).toBe(1031);
    expect(empRow[7]).toBe(12);
    expect(empRow[8]).toBe(1070);
    expect(empRow[11]).toBe("30/21");
    expect(empRow[13]).toBe(9);
  });
});
