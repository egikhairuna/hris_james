// Golden Test Acceptance Script: import-reference.ts
// Compares pure attendance engine output against reference/1_StandardReport.xls
// Usage: npx tsx scripts/import-reference.ts
// Governing Rule: R-02 (no em dashes)

import fs from "fs";
import path from "path";
import { computeAttendanceDay, formatMinutesToDuration } from "../src/server/attendance/engine";
import { ShiftConfig } from "../src/server/attendance/types";
import { convertDeviceTimeToUtc } from "../src/server/adms/date-utils";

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

const goldenFixturePath = path.resolve(__dirname, "../tests/fixtures/adms/golden_reference.json");

if (!fs.existsSync(goldenFixturePath)) {
  console.error("Golden reference fixture not found at:", goldenFixturePath);
  process.exit(1);
}

const goldenData: GoldenEmployee[] = JSON.parse(fs.readFileSync(goldenFixturePath, "utf-8"));

console.log("===============================================================================");
console.log("ABSENSI GOLDEN ACCEPTANCE TEST (reference/1_StandardReport.xls)");
console.log(`Evaluating ${goldenData.length} employees across September 2026 (30 days)`);
console.log("===============================================================================\n");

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

interface MismatchItem {
  pin: string;
  name: string;
  mismatches: string[];
}

const mismatches: MismatchItem[] = [];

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

    // Convert string punches (e.g. ["09:59", "18:05"]) to UTC Date objects in Asia/Jakarta
    const punches: Date[] = dayPunchesStr.map((timeToken) => {
      return convertDeviceTimeToUtc(`${dateStr} ${timeToken}:00`, "Asia/Jakarta");
    });

    const result = computeAttendanceDay({
      employeeId: `emp_${emp.meta.pin}`,
      dateStr,
      punches,
      shift: shift1,
      scheduleCode: "1", // Scheduled shift 1 for all days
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

    // Accumulate total exceptions (late + early leave + absent)
    totExceptionMin += (result.lateMin + result.earlyLeaveMin + result.absentMin);
  }

  // Standard report formula: Normal Work (270h = 16200 min) minus Total Exception Minutes
  const realWorkMin = Math.max(0, 16200 - totExceptionMin);
  const realWorkFormatted = formatMinutesToDuration(realWorkMin);
  const hariAbsenFormatted = `30/${presentDays}`;

  const diffs: string[] = [];

  if (totLateCount !== emp.meta.late_count) {
    diffs.push(`Terlambat Kali: expected ${emp.meta.late_count}, got ${totLateCount}`);
  }
  if (totLateMin !== emp.meta.late_min) {
    diffs.push(`Terlambat Min: expected ${emp.meta.late_min}, got ${totLateMin}`);
  }
  if (totEarlyCount !== emp.meta.early_count) {
    diffs.push(`Pulang Awal Kali: expected ${emp.meta.early_count}, got ${totEarlyCount}`);
  }
  if (totEarlyMin !== emp.meta.early_min) {
    diffs.push(`Pulang Awal Min: expected ${emp.meta.early_min}, got ${totEarlyMin}`);
  }
  if (realWorkFormatted !== emp.meta.real_work) {
    diffs.push(`Jam Kerja Real: expected ${emp.meta.real_work}, got ${realWorkFormatted}`);
  }
  if (hariAbsenFormatted !== emp.meta.hari_absen) {
    diffs.push(`Hari Absen: expected ${emp.meta.hari_absen}, got ${hariAbsenFormatted}`);
  }

  if (diffs.length > 0) {
    mismatches.push({
      pin: emp.meta.pin,
      name: emp.meta.name,
      mismatches: diffs,
    });
  } else {
    console.log(
      `✓ PASS [${emp.meta.pin}] ${emp.meta.name.padEnd(25)} | Terlambat: ${totLateCount}x (${totLateMin}m) | Pulang Awal: ${totEarlyCount}x (${totEarlyMin}m) | Real: ${realWorkFormatted} | Absen: ${hariAbsenFormatted}`
    );
  }
}

console.log("\n===============================================================================");
console.log(`SUMMARY: ${goldenData.length - mismatches.length} / ${goldenData.length} EMPLOYEES MATCHED 100%`);
console.log(`TOTAL MISMATCHES: ${mismatches.length}`);
console.log("===============================================================================");

if (mismatches.length > 0) {
  console.log("\nMISMATCH TABLE:");
  console.table(mismatches);
  process.exit(1);
} else {
  console.log("\nAll golden test targets matched with 0 errors!");
  process.exit(0);
}
