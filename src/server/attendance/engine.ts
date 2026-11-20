// Pure Deterministic Attendance Calculation Engine
// Strictly derived from reference/1_StandardReport.xls and master prompt Section 5.
// Governing Rule: R-02 (no em dashes)

import { AttendanceStatus } from "@prisma/client";
import { ComputeDayInput, ComputedDayResult, ShiftConfig } from "./types";

/**
 * Parses "HH:MM" into total minutes from start of day (0..1439).
 */
export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.trim().split(":").map(Number);
  return h * 60 + (m || 0);
}

/**
 * Formats total minutes into "H:MM" (e.g. 148:01, 270:00, 0:00).
 */
export function formatMinutesToDuration(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0:00";
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}:${mins.toString().padStart(2, "0")}`;
}

/**
 * Extracts minutes from midnight and formatted "HH:MM" for a Date in a specific timezone.
 */
export function getTimeInTimezone(date: Date, timezone = "Asia/Jakarta"): {
  minutes: number;
  timeStr: string;
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const timeStr = formatter.format(date);
  const [h, m] = timeStr.split(":").map(Number);
  return {
    minutes: h * 60 + (m || 0),
    timeStr,
  };
}

/**
 * Pure, deterministic function to compute a single employee attendance day.
 * Zero side effects.
 */
export function computeAttendanceDay(input: ComputeDayInput): ComputedDayResult {
  const {
    punches = [],
    shift,
    scheduleCode,
    adjustments = [],
    settings = {},
  } = input;

  const timezone = settings.appTimezone || "Asia/Jakarta";
  const dedupMs = (settings.dedupWindowSeconds || 60) * 1000;
  const flags: string[] = [];

  // Sort punches chronologically
  const sortedPunches = [...punches].sort((a, b) => a.getTime() - b.getTime());

  // Collapse duplicate taps within dedup window
  const validPunches: Date[] = [];
  for (const p of sortedPunches) {
    if (validPunches.length === 0) {
      validPunches.push(p);
    } else {
      const lastP = validPunches[validPunches.length - 1];
      if (p.getTime() - lastP.getTime() >= dedupMs) {
        validPunches.push(p);
      }
    }
  }

  // Handle unscheduled days (scheduleCode is null, empty, or "LIBUR")
  const scheduleCodeStr = scheduleCode !== null && scheduleCode !== undefined ? String(scheduleCode).trim() : "";
  const isUnscheduled = !scheduleCodeStr || scheduleCodeStr === "LIBUR";

  if (isUnscheduled) {
    if (validPunches.length === 0) {
      return {
        firstIn: null,
        lastOut: null,
        firstInTimeStr: "",
        lastOutTimeStr: "",
        lateMin: 0,
        earlyLeaveMin: 0,
        absentMin: 0,
        workedMin: 0,
        overtimeMin: 0,
        status: AttendanceStatus.HOLIDAY,
        flags: ["LIBUR"],
        shiftSnapshot: null,
      };
    }

    // Unscheduled punches (worked on an off day)
    const firstIn = validPunches[0];
    const lastOut = validPunches.length > 1 ? validPunches[validPunches.length - 1] : null;
    const firstInInfo = getTimeInTimezone(firstIn, timezone);
    const lastOutInfo = lastOut ? getTimeInTimezone(lastOut, timezone) : { minutes: 0, timeStr: "" };
    const workedMin = lastOut ? Math.max(0, Math.floor((lastOut.getTime() - firstIn.getTime()) / 60000)) : 0;

    return {
      firstIn,
      lastOut,
      firstInTimeStr: firstInInfo.timeStr,
      lastOutTimeStr: lastOutInfo.timeStr,
      lateMin: 0,
      earlyLeaveMin: 0,
      absentMin: 0,
      workedMin,
      overtimeMin: 0,
      status: AttendanceStatus.PRESENT,
      flags: ["UNSCHEDULED_WORK"],
      shiftSnapshot: null,
    };
  }

  // Handle Special Leave Codes (25 Cuti, 26 Keluar, SAKIT, IZIN)
  const isLeave =
    scheduleCodeStr === "25" ||
    scheduleCodeStr === "26" ||
    scheduleCodeStr === "CUTI" ||
    scheduleCodeStr === "IZIN" ||
    scheduleCodeStr === "SAKIT";

  if (isLeave) {
    return {
      firstIn: null,
      lastOut: null,
      firstInTimeStr: "",
      lastOutTimeStr: "",
      lateMin: 0,
      earlyLeaveMin: 0,
      absentMin: 0,
      workedMin: 0,
      overtimeMin: 0,
      status: AttendanceStatus.LEAVE,
      flags: [`LEAVE_${scheduleCodeStr}`],
      shiftSnapshot: shift,
    };
  }

  // Default shift if not explicitly provided: Shift 1 (09:00 to 18:00, 540 min)
  const effectiveShift: ShiftConfig = shift || {
    code: "1",
    name: "Shift 1",
    startTime: "09:00",
    endTime: "18:00",
    workMinutes: 540,
    graceMinutes: 0,
    breakMinutes: 0,
    crossesMidnight: false,
  };

  const startMin = parseTimeToMinutes(effectiveShift.startTime);
  const endMin = parseTimeToMinutes(effectiveShift.endTime);
  const durationMin = effectiveShift.workMinutes || 540;
  const graceMin = effectiveShift.graceMinutes || 0;
  const breakMin = effectiveShift.breakMinutes || 0;
  const midpointMin = Math.floor((startMin + endMin) / 2); // 13:30 (810 min) for Shift 1

  let firstIn: Date | null = null;
  let lastOut: Date | null = null;
  let firstInTimeStr = "";
  let lastOutTimeStr = "";
  let lateMin = 0;
  let earlyLeaveMin = 0;
  let absentMin = 0;
  let workedMin = 0;
  let overtimeMin = 0;
  let status: AttendanceStatus = AttendanceStatus.ABSENT;

  // Case 1: 0 punches on scheduled day -> ABSENT for full shift duration
  if (validPunches.length === 0) {
    absentMin = durationMin;
    status = AttendanceStatus.ABSENT;
  }
  // Case 2: Exactly 1 punch on scheduled day -> classified by shift midpoint (Section 5)
  else if (validPunches.length === 1) {
    const singlePunch = validPunches[0];
    const punchInfo = getTimeInTimezone(singlePunch, timezone);

    // Punch before shift midpoint (13:30): MASUK with NO keluar
    if (punchInfo.minutes < midpointMin) {
      firstIn = singlePunch;
      firstInTimeStr = punchInfo.timeStr;
      lateMin = Math.max(0, punchInfo.minutes - startMin - graceMin);
      earlyLeaveMin = 0;
      absentMin = Math.max(0, durationMin - lateMin);
      workedMin = 0;
      status = AttendanceStatus.INCOMPLETE;
      flags.push("INCOMPLETE_NO_OUT");
    }
    // Punch at or after shift midpoint (13:30): KELUAR with NO masuk
    else {
      lastOut = singlePunch;
      lastOutTimeStr = punchInfo.timeStr;
      lateMin = 0;
      earlyLeaveMin = Math.max(0, endMin - punchInfo.minutes);
      absentMin = Math.max(0, durationMin - earlyLeaveMin);
      workedMin = 0;
      status = AttendanceStatus.INCOMPLETE;
      flags.push("INCOMPLETE_NO_IN");
    }
  }
  // Case 3: 2 or more valid punches
  else {
    firstIn = validPunches[0];
    lastOut = validPunches[validPunches.length - 1];

    const firstInInfo = getTimeInTimezone(firstIn, timezone);
    const lastOutInfo = getTimeInTimezone(lastOut, timezone);
    firstInTimeStr = firstInInfo.timeStr;
    lastOutTimeStr = lastOutInfo.timeStr;

    let inMin = firstInInfo.minutes;
    let outMin = lastOutInfo.minutes;

    // Handle shift crossing midnight if configured
    if (effectiveShift.crossesMidnight && outMin < inMin) {
      outMin += 24 * 60;
    }

    lateMin = Math.max(0, inMin - startMin - graceMin);
    earlyLeaveMin = Math.max(0, endMin - outMin);
    absentMin = 0;

    // Worked minutes: total elapsed minutes between in and out minus break
    const rawElapsedMin = Math.floor((lastOut.getTime() - firstIn.getTime()) / 60000);
    workedMin = Math.max(0, rawElapsedMin - breakMin);

    // Overtime: default 0 (overtimeEnabled default false per Section 5)
    overtimeMin = 0;

    // Determine status
    if (lateMin > 0 && earlyLeaveMin > 0) {
      status = AttendanceStatus.LATE_AND_EARLY;
    } else if (lateMin > 0) {
      status = AttendanceStatus.LATE;
    } else if (earlyLeaveMin > 0) {
      status = AttendanceStatus.EARLY_LEAVE;
    } else {
      status = AttendanceStatus.PRESENT;
    }
  }

  // Apply manual adjustments overlay if provided
  if (adjustments && adjustments.length > 0) {
    for (const adj of adjustments) {
      if (adj.field === "status" && adj.value) {
        status = adj.value as AttendanceStatus;
      } else if (adj.field === "lateMin" && adj.value !== null) {
        lateMin = Number(adj.value);
      } else if (adj.field === "earlyLeaveMin" && adj.value !== null) {
        earlyLeaveMin = Number(adj.value);
      } else if (adj.field === "absentMin" && adj.value !== null) {
        absentMin = Number(adj.value);
      } else if (adj.field === "workedMin" && adj.value !== null) {
        workedMin = Number(adj.value);
      }
    }
    flags.push("MANUAL_ADJUSTED");
  }

  return {
    firstIn,
    lastOut,
    firstInTimeStr,
    lastOutTimeStr,
    lateMin,
    earlyLeaveMin,
    absentMin,
    workedMin,
    overtimeMin,
    status,
    flags,
    shiftSnapshot: effectiveShift,
  };
}
