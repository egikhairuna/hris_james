// Types and Interfaces for Excel Report Generation
// Governing Rule: R-02 (no em dashes)

export interface ReportFilterOptions {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  departmentId?: string; // "ALL" or specific ID
  employeeIds?: string[]; // Empty for all
  includedSheets?: {
    jadwalInfo: boolean;
    statAbsen: boolean;
    lapLogAbsen: boolean;
    exceptionStat: boolean;
    kartuLaporan: boolean;
  };
  format: "xlsx" | "xls";
}

export interface ReportEmployeeData {
  id: string;
  pin: string;
  name: string;
  departmentName: string;
}

export interface ReportDayData {
  day: number;
  dateStr: string;
  dayName: string; // SIL, RAB, KAM, etc.
  scheduleCode: string; // 1, 25, 26, Libur
  shiftName: string;
  firstIn: string | null;
  lastOut: string | null;
  allPunches: string[]; // ["08:55", "18:05"]
  lateMin: number;
  earlyLeaveMin: number;
  absentMin: number;
  workedMin: number;
  status: string;
  flags: string[];
}

export interface EmployeeReportRecord {
  employee: ReportEmployeeData;
  days: ReportDayData[];
  summary: {
    normalWorkMinutes: number; // e.g. 16200 min = 270:00
    realWorkMinutes: number; // e.g. 8881 min = 148:01
    lateCount: number;
    lateMinutes: number;
    earlyLeaveCount: number;
    earlyLeaveMinutes: number;
    absentDays: number;
    presentDays: number;
    scheduledDays: number;
    overtimeWorkdayMinutes: number;
    overtimeHolidayMinutes: number;
    keluarDays: number;
    aflDays: number;
  };
}

export interface ReportDataset {
  dateRangeStr: string; // "YYYY-MM-DD ~ YYYY-MM-DD"
  startDate: string;
  endDate: string;
  daysList: { day: number; dateStr: string; dayName: string }[];
  employees: EmployeeReportRecord[];
  generatedAt: string;
}
