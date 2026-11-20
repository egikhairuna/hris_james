import { describe, it, expect } from "vitest";

describe("Employee Calendar and Formatting Logic", () => {
  it("formats Indonesian standard report weekdays correctly", () => {
    // Weekday abbreviations matching Sheet 1 of standard report: SIL, RAB, KAM, JUM, SAB, MIN, SEN
    const dayNames = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

    // 2026-09-01 was a Tuesday (SIL in Indonesian report)
    const d1 = new Date(Date.UTC(2026, 8, 1));
    expect(dayNames[d1.getUTCDay()]).toBe("SIL");

    // 2026-09-02 was a Wednesday (RAB)
    const d2 = new Date(Date.UTC(2026, 8, 2));
    expect(dayNames[d2.getUTCDay()]).toBe("RAB");

    // 2026-09-05 was a Saturday (SAB)
    const d5 = new Date(Date.UTC(2026, 8, 5));
    expect(dayNames[d5.getUTCDay()]).toBe("SAB");

    // 2026-09-06 was a Sunday (MIN)
    const d6 = new Date(Date.UTC(2026, 8, 6));
    expect(dayNames[d6.getUTCDay()]).toBe("MIN");
  });

  it("calculates accurate worked time duration formatting", () => {
    function formatWorked(minutes: number): string {
      if (minutes <= 0) return "0:00";
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      return `${h}:${String(m).padStart(2, "0")}`;
    }

    expect(formatWorked(0)).toBe("0:00");
    expect(formatWorked(550)).toBe("9:10");
    expect(formatWorked(540)).toBe("9:00");
    expect(formatWorked(148 * 60 + 1)).toBe("148:01");
  });
});
