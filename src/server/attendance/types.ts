// Attendance Rules Engine Types & Interfaces
// Governing Rule: R-02 (no em dashes)

import { AttendanceStatus } from "@prisma/client";

export interface ShiftConfig {
  id?: string;
  code: number | string;
  name: string;
  startTime: string; // "HH:MM" e.g. "09:00"
  endTime: string;   // "HH:MM" e.g. "18:00"
  workMinutes: number; // e.g. 540 or 480
  graceMinutes?: number; // default 0
  breakMinutes?: number; // default 0
  crossesMidnight?: boolean; // default false
  color?: string;
  isFlatRule?: boolean;
}

export interface AttendanceSettings {
  dedupWindowSeconds?: number; // default 60
  overtimeEnabled?: boolean;   // default false
  appTimezone?: string;        // default "Asia/Jakarta"
}

export interface ManualAdjustment {
  field: string;
  value: string | number | null;
  reason: string;
}

export interface ComputeDayInput {
  employeeId: string;
  dateStr: string; // "YYYY-MM-DD"
  punches: Date[]; // UTC Date objects for this day
  shift: ShiftConfig | null;
  scheduleCode?: string | number | null; // 1, 25 (Cuti), 26 (Keluar), null (Libur)
  adjustments?: ManualAdjustment[];
  settings?: AttendanceSettings;
}

export interface ComputedDayResult {
  firstIn: Date | null;
  lastOut: Date | null;
  firstInTimeStr: string;  // "HH:MM" or ""
  lastOutTimeStr: string;  // "HH:MM" or ""
  lateMin: number;
  earlyLeaveMin: number;
  absentMin: number;
  workedMin: number;
  overtimeMin: number;
  status: AttendanceStatus;
  flags: string[];
  shiftSnapshot: ShiftConfig | null;
}
