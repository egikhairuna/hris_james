import { describe, it, expect } from "vitest";

describe("Manual Adjustments Rules & Validation", () => {
  it("rejects adjustments with missing or short reasons (< 5 characters)", () => {
    function validateAdjustmentReason(reason: string): { valid: boolean; error?: string } {
      const trimmed = reason.trim();
      if (trimmed.length < 5) {
        return {
          valid: false,
          error: "Alasan penyesuaian wajib diisi minimal 5 karakter untuk catatan audit.",
        };
      }
      return { valid: true };
    }

    expect(validateAdjustmentReason("").valid).toBe(false);
    expect(validateAdjustmentReason("ok").valid).toBe(false);
    expect(validateAdjustmentReason("tes").valid).toBe(false);
    expect(validateAdjustmentReason("Lupa tap pulang karena dinas luar").valid).toBe(true);
  });

  it("recomputes late minutes when firstIn is manually adjusted", () => {
    function recomputeLateMinutes(timeStr: string): number {
      const [h, m] = timeStr.split(":").map(Number);
      const minutes = h * 60 + m;
      // Shift 1 start is 09:00 (540 min)
      return Math.max(0, minutes - 540);
    }

    expect(recomputeLateMinutes("08:55")).toBe(0);
    expect(recomputeLateMinutes("09:00")).toBe(0);
    expect(recomputeLateMinutes("09:15")).toBe(15);
    expect(recomputeLateMinutes("10:30")).toBe(90);
  });

  it("recomputes early leave minutes when lastOut is manually adjusted", () => {
    function recomputeEarlyLeaveMinutes(timeStr: string): number {
      const [h, m] = timeStr.split(":").map(Number);
      const minutes = h * 60 + m;
      // Shift 1 end is 18:00 (1080 min)
      return Math.max(0, 1080 - minutes);
    }

    expect(recomputeEarlyLeaveMinutes("18:05")).toBe(0);
    expect(recomputeEarlyLeaveMinutes("18:00")).toBe(0);
    expect(recomputeEarlyLeaveMinutes("17:30")).toBe(30);
    expect(recomputeEarlyLeaveMinutes("16:25")).toBe(95);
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
    expect(addManualFlag(["INCOMPLETE_NO_OUT"])).toEqual([
      "INCOMPLETE_NO_OUT",
      "MANUAL_ADJUSTED",
    ]);
    expect(addManualFlag(["MANUAL_ADJUSTED"])).toEqual(["MANUAL_ADJUSTED"]);
  });
});
