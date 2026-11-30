import { describe, it, expect, vi } from "vitest";
import { buildHorizontalMonthlyReportWorkbook } from "@/server/reports/horizontal-sheet-generator";
import { ReportDataset } from "@/server/reports/types";

// Mock prisma.holiday to return empty array for basic test
vi.mock("@/lib/db", () => ({
  prisma: {
    holiday: {
      findMany: vi.fn().mockResolvedValue([
        // Mock 1 national holiday on a weekday (e.g. 2026-09-15 Tuesday)
        { id: "h1", date: new Date("2026-09-15T00:00:00.000Z"), name: "Maulid Nabi", isNational: true },
      ]),
    },
  },
}));

describe("Horizontal Single-Sheet Monthly Report Generator", () => {
  it("builds a single sheet with side-by-side employees and rebalanced summary", async () => {
    // Generate dummy dataset for September 2026 (30 days)
    const days = Array.from({ length: 30 }, (_, i) => {
      const day = i + 1;
      const dStr = `2026-09-${String(day).padStart(2, "0")}`;
      const dObj = new Date(`${dStr}T00:00:00.000Z`);
      const dayOfWeek = dObj.getUTCDay();
      return {
        dateStr: dStr,
        day,
        dayName: ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"][dayOfWeek],
      };
    });

    const dataset: ReportDataset = {
      dateRangeStr: "01/09/2026 ~ 30/09/2026",
      startDate: "2026-09-01",
      endDate: "2026-09-30",
      generatedAt: new Date().toISOString(),
      daysList: days,
      employees: [
        {
          employee: {
            id: "emp1",
            name: "Rizal Rangga Pratama",
            pin: "001",
            departmentName: "Graphic Design",
          },
          summary: {
            normalWorkMinutes: 10080,
            realWorkMinutes: 930,
            lateCount: 0,
            lateMinutes: 0,
            earlyLeaveCount: 0,
            earlyLeaveMinutes: 0,
            absentDays: 1,
            presentDays: 2,
            scheduledDays: 21,
            overtimeWorkdayMinutes: 0,
            overtimeHolidayMinutes: 0,
            keluarDays: 0,
            aflDays: 0,
          },
          days: days.map((d, idx) => {
            const baseDay = {
              day: d.day,
              dateStr: d.dateStr,
              dayName: d.dayName,
              scheduleCode: "1",
              shiftName: "Shift Flat (08:00 - 21:00)",
              allPunches: [] as string[],
              earlyLeaveMin: 0,
              absentMin: 0,
              flags: [] as string[],
            };

            // Suppose worked on day 1 (8 hours: 480 min)
            if (idx === 0) {
              return {
                ...baseDay,
                status: "HADIR",
                firstIn: "08:00",
                lastOut: "16:00",
                allPunches: ["08:00", "16:00"],
                workedMin: 480,
                lateMin: 0,
              };
            }
            // Day 2: under 8 hours (7h 30m: 450 min) -> should be highlighted orange
            if (idx === 1) {
              return {
                ...baseDay,
                status: "HADIR",
                firstIn: "08:00",
                lastOut: "15:30",
                allPunches: ["08:00", "15:30"],
                workedMin: 450,
                lateMin: 0,
              };
            }
            // Day 3: Sick (Sakit)
            if (idx === 2) {
              return {
                ...baseDay,
                status: "LEAVE_SAKIT",
                firstIn: null,
                lastOut: null,
                workedMin: 0,
                lateMin: 0,
              };
            }
            return {
              ...baseDay,
              status: "OFF",
              firstIn: null,
              lastOut: null,
              workedMin: 0,
              lateMin: 0,
            };
          }),
        },
      ],
    };

    const wb = await buildHorizontalMonthlyReportWorkbook(dataset);
    expect(wb.worksheets.length).toBe(1);

    const sheet = wb.getWorksheet("Rekap Presensi Bulanan");
    expect(sheet).toBeDefined();

    // Row 1: Employee name
    expect(sheet?.getCell(1, 1).value).toBe("Rizal Rangga Pratama");

    // Row 2: Sub-headers
    expect(sheet?.getCell(2, 1).value).toBe("Minggu Tgl");
    expect(sheet?.getCell(2, 2).value).toBe("Masuk");
    expect(sheet?.getCell(2, 3).value).toBe("Keluar");
    expect(sheet?.getCell(2, 4).value).toBe("Total");

    // Row 3 (Day 1): 8 hours
    expect(sheet?.getCell(3, 2).value).toBe("08:00");
    expect(sheet?.getCell(3, 3).value).toBe("16:00");
    expect(sheet?.getCell(3, 4).value).toBe("8:00");

    // Row 4 (Day 2): 7h 30m, under 8h orange fill
    expect(sheet?.getCell(4, 4).value).toBe("7:30");
    const totalCellFill = sheet?.getCell(4, 4).fill as { fgColor?: { argb?: string } } | undefined;
    expect(totalCellFill).toBeDefined();
    expect(totalCellFill?.fgColor?.argb).toBe("FFFDBA74"); // Orange 300

    // Row 5 (Day 3): Sakit
    expect(sheet?.getCell(5, 2).value).toBe("Sakit");
  });
});
