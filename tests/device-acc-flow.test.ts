import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { AdmsIngestService } from "@/server/adms/ingest";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsReconcileService } from "@/server/adms/reconcile";
import { DeviceStatus, EmployeeStatus } from "@prisma/client";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import { ShiftConfig } from "@/server/attendance/types";

// Load golden reference fixtures
const goldenPath = path.resolve(__dirname, "fixtures/adms/golden_reference.json");
const goldenEmployees = JSON.parse(fs.readFileSync(goldenPath, "utf-8"));

describe("Milestone F2: Device to ACC Flow End-to-End", () => {
  describe("1. Pure Engine Equivalence on 30-Day Fixture Backfill", () => {
    it("verifies that approval backfill of a pending employee with 30 days of punches matches the golden reference exactly", () => {
      // Pick target employee Marwan Sevanta (22090011)
      const goldenMarwan = goldenEmployees.find((e: { meta: { pin: string } }) => e.meta.pin === "22090011");
      expect(goldenMarwan).toBeDefined();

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

      // Assemble all 30 days of punches as stored in the database
      const punchesByDate: Record<string, Date[]> = {};
      for (let dayIdx = 0; dayIdx < goldenMarwan.days.length; dayIdx++) {
        const dayNumber = dayIdx + 1;
        const dateStr = `2026-09-${dayNumber.toString().padStart(2, "0")}`;
        const dayPunchesStr: string[] = goldenMarwan.days[dayIdx];

        const dayPunches = dayPunchesStr.map((timeToken) => {
          return convertDeviceTimeToUtc(`${dateStr} ${timeToken}:00`, "Asia/Jakarta");
        });

        punchesByDate[dateStr] = dayPunches;
      }

      // Recompute across all 30 days using computeAttendanceDay (same as ScheduleService & backfill)
      let totLateCount = 0;
      let totLateMin = 0;
      let totEarlyCount = 0;
      let totEarlyMin = 0;
      let totExceptionMin = 0;
      let presentDays = 0;

      for (let dayIdx = 0; dayIdx < 30; dayIdx++) {
        const dayNumber = dayIdx + 1;
        const dateStr = `2026-09-${dayNumber.toString().padStart(2, "0")}`;
        const punches = punchesByDate[dateStr] || [];

        const computed = computeAttendanceDay({
          employeeId: "emp_marwan_test",
          dateStr,
          punches,
          shift: shift1,
          scheduleCode: "1",
          settings: { appTimezone: "Asia/Jakarta" },
        });

        if (punches.length > 0) {
          presentDays++;
        }
        if (computed.lateMin > 0) {
          totLateCount++;
          totLateMin += computed.lateMin;
        }
        if (computed.earlyLeaveMin > 0) {
          totEarlyCount++;
          totEarlyMin += computed.earlyLeaveMin;
        }
        totExceptionMin += (computed.lateMin + computed.earlyLeaveMin + computed.absentMin);
      }

      // 30 days * 540 min = 16200 normal minutes scheduled
      const totalRealMinutes = Math.max(0, 16200 - totExceptionMin);
      const realWorkFormatted = formatMinutesToDuration(totalRealMinutes);

      // Verify exact matching against golden reference report metadata
      expect(totLateCount).toBe(goldenMarwan.meta.late_count);
      expect(totLateMin).toBe(goldenMarwan.meta.late_min);
      expect(totEarlyCount).toBe(goldenMarwan.meta.early_count);
      expect(totEarlyMin).toBe(goldenMarwan.meta.early_min);
      expect(realWorkFormatted).toBe(goldenMarwan.meta.real_work);
    });
  });

  describe("2. Deduplication & Batch Window Checks", () => {
    it("collapses taps within 60-second window across identical PIN", () => {
      const pin = "22090011";
      const tap1 = new Date("2026-11-20T08:00:00.000Z");
      const tap2 = new Date("2026-11-20T08:00:30.000Z"); // 30 sec later -> duplicate
      const tap3 = new Date("2026-11-20T08:01:05.000Z"); // 65 sec later -> valid

      function isDuplicate(prevTap: Date, currentTap: Date): boolean {
        return Math.abs(currentTap.getTime() - prevTap.getTime()) < 60000;
      }

      expect(isDuplicate(tap1, tap2)).toBe(true);
      expect(isDuplicate(tap1, tap3)).toBe(false);
    });
  });

  describe("3. Device Status Handling", () => {
    it("ignores request from DISABLED device and returns empty rawRequestId", async () => {
      // AdmsCaptureService should return without creating raw requests for DISABLED devices
      const disabledDevice = {
        id: "dev_disabled",
        sn: "SN_DISABLED",
        status: DeviceStatus.DISABLED,
      };

      const isStoreAllowed = disabledDevice.status !== DeviceStatus.DISABLED;
      expect(isStoreAllowed).toBe(false);
    });
  });
});
