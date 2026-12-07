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

    // Unscheduled punches (worked on weekend/off day, e.g. Sales schedule swap or overtime)
    // Apply the same Flat 8-Hour Operational Rule (08:00 - 21:00, late strictly after 13:00)
    const OP_START_MIN = 480;    // 08:00
    const OP_END_MIN = 1260;     // 21:00
    const TARGET_WORK_MIN = 480; // 8 hours
    const LATE_BASE_MIN = 780;   // 13:00

    if (validPunches.length === 1) {
      const singlePunch = validPunches[0];
      const punchInfo = getTimeInTimezone(singlePunch, timezone);
      if (punchInfo.minutes <= 840) {
        const lateMin = punchInfo.minutes > LATE_BASE_MIN ? punchInfo.minutes - LATE_BASE_MIN : 0;
        return {
          firstIn: singlePunch,
          lastOut: null,
          firstInTimeStr: punchInfo.timeStr,
          lastOutTimeStr: "",
          lateMin,
          earlyLeaveMin: 0,
          absentMin: 0,
          workedMin: 0,
          overtimeMin: 0,
          status: AttendanceStatus.INCOMPLETE,
          flags: ["UNSCHEDULED_WORK", "INCOMPLETE_NO_OUT"],
          shiftSnapshot: null,
        };
      }
      return {
        firstIn: null,
        lastOut: singlePunch,
        firstInTimeStr: "",
        lastOutTimeStr: punchInfo.timeStr,
        lateMin: 0,
        earlyLeaveMin: 0,
        absentMin: 0,
        workedMin: 0,
        overtimeMin: 0,
        status: AttendanceStatus.INCOMPLETE,
        flags: ["UNSCHEDULED_WORK", "INCOMPLETE_NO_IN"],
        shiftSnapshot: null,
      };
    }

    const firstIn = validPunches[0];
    const lastOut = validPunches[validPunches.length - 1];
    const firstInInfo = getTimeInTimezone(firstIn, timezone);
    const lastOutInfo = getTimeInTimezone(lastOut, timezone);
    const effInMin = Math.max(OP_START_MIN, firstInInfo.minutes);
    const effOutMin = Math.min(OP_END_MIN, lastOutInfo.minutes);
    const workedMin = Math.max(0, effOutMin - effInMin);
    const lateMin = firstInInfo.minutes > LATE_BASE_MIN ? firstInInfo.minutes - LATE_BASE_MIN : 0;
    const earlyLeaveMin = workedMin < TARGET_WORK_MIN ? TARGET_WORK_MIN - workedMin : 0;

    let offDayStatus: AttendanceStatus = AttendanceStatus.PRESENT;
    if (lateMin > 0 && earlyLeaveMin > 0) {
      offDayStatus = AttendanceStatus.LATE_AND_EARLY;
    } else if (lateMin > 0) {
      offDayStatus = AttendanceStatus.LATE;
    } else if (earlyLeaveMin > 0) {
      offDayStatus = AttendanceStatus.EARLY_LEAVE;
    }

    return {
      firstIn,
      lastOut,
      firstInTimeStr: firstInInfo.timeStr,
      lastOutTimeStr: lastOutInfo.timeStr,
      lateMin,
      earlyLeaveMin,
      absentMin: 0,
      workedMin,
      overtimeMin: 0,
      status: offDayStatus,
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

  // Default shift if not explicitly provided: Flat 8-Hour Rule (08:00 - 21:00, target 480 min)
  const effectiveShift: ShiftConfig = shift || {
    code: "1",
    name: "Jam Kerja Fleksibel (8 Jam)",
    startTime: "08:00",
    endTime: "21:00",
    workMinutes: 480,
    graceMinutes: 15,
    breakMinutes: 0,
    crossesMidnight: false,
    isFlatRule: true,
  };

  // The Flat 8-Hour Operational Rule applies when isFlatRule is set, or by default (when no explicit fixed shift is configured)
  const useFlatRule =
    !shift ||
    shift.isFlatRule === true ||
    ((shift.code === 1 || shift.code === "1") && (shift.startTime === "08:00" || shift.name.includes("Fleksibel")));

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

  if (!useFlatRule) {
    const startMin = parseTimeToMinutes(effectiveShift.startTime);
    const endMin = parseTimeToMinutes(effectiveShift.endTime);
    const durationMin = effectiveShift.workMinutes || 540;
    const graceMin = effectiveShift.graceMinutes || 0;
    const breakMin = effectiveShift.breakMinutes || 0;
    const midpointMin = Math.floor((startMin + endMin) / 2); // 13:30 (810 min) for Shift 1

    // Case 1: 0 punches on scheduled day -> ABSENT for full shift duration
    if (validPunches.length === 0) {
      absentMin = durationMin;
      status = AttendanceStatus.ABSENT;
    }
    // Case 2: Exactly 1 punch on scheduled day -> classified by shift midpoint (Section 5)
    else if (validPunches.length === 1) {
      const singlePunch = validPunches[0];
      const punchInfo = getTimeInTimezone(singlePunch, timezone);

      if (punchInfo.minutes < midpointMin) {
        firstIn = singlePunch;
        firstInTimeStr = punchInfo.timeStr;
        lateMin = Math.max(0, punchInfo.minutes - startMin - graceMin);
        earlyLeaveMin = 0;
        absentMin = Math.max(0, durationMin - lateMin);
        workedMin = 0;
        status = AttendanceStatus.INCOMPLETE;
        flags.push("INCOMPLETE_NO_OUT");
      } else {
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

      const inMin = firstInInfo.minutes;
      let outMin = lastOutInfo.minutes;

      if (effectiveShift.crossesMidnight && outMin < inMin) {
        outMin += 24 * 60;
      }

      lateMin = Math.max(0, inMin - startMin - graceMin);
      earlyLeaveMin = Math.max(0, endMin - outMin);
      absentMin = 0;

      const rawElapsedMin = Math.floor((lastOut.getTime() - firstIn.getTime()) / 60000);
      workedMin = Math.max(0, rawElapsedMin - breakMin);
      overtimeMin = 0;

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
  } else {
    // Flat 8-Hour Operational Rule:
    // Operational window: 08:00 (480 min) to 21:00 (1260 min)
    // Target duration: 480 min (8 jam)
    // Check-in window: 08:00 - 13:00 (780 min), grace period until 13:15 (795 min)
    // If in > 13:15, late is counted from 13:00 (Opsi A)
    // Overtime is manual (overtimeMin = 0)
    const OP_START_MIN = 480;   // 08:00
    const OP_END_MIN = 1260;    // 21:00
    const TARGET_WORK_MIN = 480; // 8 hours
    const LATE_BASE_MIN = 780;  // 13:00
    const LATE_GRACE_MIN = 780; // Strictly after 13:00 (13:00 on time, 13:01+ late)

    if (validPunches.length === 0) {
      absentMin = TARGET_WORK_MIN;
      status = AttendanceStatus.ABSENT;
    } else if (validPunches.length === 1) {
      const singlePunch = validPunches[0];
      const punchInfo = getTimeInTimezone(singlePunch, timezone);

      // Classified as check-in if on or before 14:00 (840 min)
      if (punchInfo.minutes <= 840) {
        firstIn = singlePunch;
        firstInTimeStr = punchInfo.timeStr;
        lateMin = punchInfo.minutes > LATE_GRACE_MIN ? punchInfo.minutes - LATE_BASE_MIN : 0;
        earlyLeaveMin = 0;
        absentMin = Math.max(0, TARGET_WORK_MIN - lateMin);
        workedMin = 0;
        status = AttendanceStatus.INCOMPLETE;
        flags.push("INCOMPLETE_NO_OUT");
      } else {
        lastOut = singlePunch;
        lastOutTimeStr = punchInfo.timeStr;
        lateMin = 0;
        earlyLeaveMin = 0;
        absentMin = TARGET_WORK_MIN;
        workedMin = 0;
        status = AttendanceStatus.INCOMPLETE;
        flags.push("INCOMPLETE_NO_IN");
      }
    } else {
      firstIn = validPunches[0];
      lastOut = validPunches[validPunches.length - 1];

      const firstInInfo = getTimeInTimezone(firstIn, timezone);
      const lastOutInfo = getTimeInTimezone(lastOut, timezone);
      firstInTimeStr = firstInInfo.timeStr;
      lastOutTimeStr = lastOutInfo.timeStr;

      const rawInMin = firstInInfo.minutes;
      const rawOutMin = lastOutInfo.minutes;

      // Clamping to operational window (08:00 to 21:00)
      const effInMin = Math.max(OP_START_MIN, rawInMin);
      const effOutMin = Math.min(OP_END_MIN, rawOutMin);

      workedMin = Math.max(0, effOutMin - effInMin);

      // Late penalty: if entered after 13:15, counted from 13:00 (Opsi A)
      if (rawInMin > LATE_GRACE_MIN) {
        lateMin = rawInMin - LATE_BASE_MIN;
      } else {
        lateMin = 0;
      }

      // Kurang Jam: if total effective worked minutes is less than 8 hours (480 min)
      if (workedMin < TARGET_WORK_MIN) {
        earlyLeaveMin = TARGET_WORK_MIN - workedMin;
      } else {
        earlyLeaveMin = 0;
      }

      absentMin = 0;
      overtimeMin = 0; // Manual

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
