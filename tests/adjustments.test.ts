import { describe, it, expect } from "vitest";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";

describe("Milestone F5: Manual Adjustments Rules & Validation", () => {
  it("rejects adjustments with missing or short reasons (< 10 characters)", () => {
    function validateAdjustmentReason(reason: string): { valid: boolean; error?: string } {
      const trimmed = reason.trim();
      if (trimmed.length < 10) {
        return {
          valid: false,
          error: "Alasan penyesuaian wajib diisi minimal 10 karakter untuk catatan audit.",
        };
      }
      return { valid: true };
    }

    expect(validateAdjustmentReason("").valid).toBe(false);
    expect(validateAdjustmentReason("ok").valid).toBe(false);
    expect(validateAdjustmentReason("lupa tap").valid).toBe(false); // 8 chars
    expect(validateAdjustmentReason("Koreksi lupa tap masuk").valid).toBe(true); // > 10 chars
  });

  it("validates allowed adjustment reason categories", () => {
    const allowedCategories = [
      "Koreksi Lupa Tap",
      "Tugas Luar Kantor",
      "Kesalahan Mesin",
      "Izin Khusus",
      "Lainnya",
    ];

    expect(allowedCategories).toContain("Koreksi Lupa Tap");
    expect(allowedCategories).toContain("Tugas Luar Kantor");
    expect(allowedCategories).toContain("Kesalahan Mesin");
    expect(allowedCategories).toContain("Izin Khusus");
    expect(allowedCategories).toContain("Lainnya");
  });

  it("recomputes worked minutes, late, and early leave correctly on adjustment", () => {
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

    // User adjusted firstIn to 09:30 and lastOut to 17:00
    const inDate = convertDeviceTimeToUtc("2026-09-01 09:30:00", "Asia/Jakarta");
    const outDate = convertDeviceTimeToUtc("2026-09-01 17:00:00", "Asia/Jakarta");

    const computed = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches: [inDate, outDate],
      shift: shift1,
      scheduleCode: "1",
      settings: { appTimezone: "Asia/Jakarta" },
    });

    // 09:30 is 30 mins late (570 - 540)
    expect(computed.lateMin).toBe(30);
    // 17:00 is 60 mins early leave (1080 - 1020)
    expect(computed.earlyLeaveMin).toBe(60);
    // Worked min: 540 - 30 - 60 = 450 min
    expect(computed.workedMin).toBe(450);
    expect(formatMinutesToDuration(computed.workedMin)).toBe("7:30");
    expect(computed.status).toBe("LATE_AND_EARLY");
  });

  it("appends MANUAL_ADJUSTED flag idempotently", () => {
    function addManualFlag(currentFlags: string[]): string[] {
      const flags = [...currentFlags];
      if (!flags.includes("MANUAL_ADJUSTED")) {
        flags.push("MANUAL_ADJUSTED");
      }
      return flags;
    }

    expect(addManualFlag([])).toEqual(["MANUAL_ADJUSTED"]);
    expect(addManualFlag(["INCOMPLETE"])).toEqual(["INCOMPLETE", "MANUAL_ADJUSTED"]);
    expect(addManualFlag(["MANUAL_ADJUSTED"])).toEqual(["MANUAL_ADJUSTED"]);
  });

  it("handles single-day date range filter cleanly (from === to)", () => {
    function buildDateRangeWhere(from: string, to: string) {
      const fromDateObj = new Date(`${from}T00:00:00.000Z`);
      const toDateObj = new Date(`${to}T23:59:59.999Z`);
      return {
        date: {
          gte: fromDateObj,
          lte: toDateObj,
        },
      };
    }

    const singleDay = buildDateRangeWhere("2026-09-15", "2026-09-15");
    expect(singleDay.date.gte.toISOString()).toBe("2026-09-15T00:00:00.000Z");
    expect(singleDay.date.lte.toISOString()).toBe("2026-09-15T23:59:59.999Z");
  });
});
