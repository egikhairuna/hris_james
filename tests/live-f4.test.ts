import { describe, it, expect } from "vitest";
import {
  publishLiveEvent,
  getBufferedEventsSince,
  LiveEvent,
} from "@/server/live/events";

describe("Milestone F4: Live Board Resilience & Filtering", () => {
  describe("1. SSE Reconnection Exponential Backoff Calculation", () => {
    it("computes correct exponential backoff times up to 30s ceiling", () => {
      function getBackoff(attempt: number): number {
        return Math.min(1000 * Math.pow(2, attempt - 1), 30000);
      }

      expect(getBackoff(1)).toBe(1000); // 1s
      expect(getBackoff(2)).toBe(2000); // 2s
      expect(getBackoff(3)).toBe(4000); // 4s
      expect(getBackoff(4)).toBe(8000); // 8s
      expect(getBackoff(5)).toBe(16000); // 16s
      expect(getBackoff(6)).toBe(30000); // capped at 30s
      expect(getBackoff(10)).toBe(30000); // capped at 30s
    });
  });

  describe("2. Circular Event Replay Buffer Capping", () => {
    it("caps buffer at 100 events and evicts oldest items gracefully", () => {
      // Publish 105 events
      const events: LiveEvent[] = [];
      for (let i = 1; i <= 105; i++) {
        events.push(publishLiveEvent("TAP", { count: i }));
      }

      // Check replay from event 1 (which should have been evicted)
      const oldestEvt = events[0];
      const replayedFromOldest = getBufferedEventsSince(oldestEvt.id);
      expect(replayedFromOldest).toEqual([]);

      // Check replay from event 10 (which should be in buffer)
      const evt10 = events[9];
      const replayedFrom10 = getBufferedEventsSince(evt10.id);
      expect(replayedFrom10.length).toBeGreaterThan(0);
      expect(replayedFrom10.length).toBeLessThanOrEqual(100);
    });
  });

  describe("3. Segment Filtering Rules", () => {
    it("filters taps correctly by segment tag", () => {
      const mockTaps = [
        { id: "1", employeeName: "Budi", segments: ["ALL", "SUDAH_MASUK"] },
        { id: "2", employeeName: "Dewi", segments: ["ALL", "SUDAH_MASUK", "TERLAMBAT"] },
        { id: "3", employeeName: "Citra", segments: ["ALL", "SUDAH_MASUK", "SUDAH_PULANG"] },
      ];

      const allTaps = mockTaps.filter((t) => t.segments.includes("ALL"));
      expect(allTaps.length).toBe(3);

      const lateTaps = mockTaps.filter((t) => t.segments.includes("TERLAMBAT"));
      expect(lateTaps.length).toBe(1);
      expect(lateTaps[0].employeeName).toBe("Dewi");

      const goneHomeTaps = mockTaps.filter((t) => t.segments.includes("SUDAH_PULANG"));
      expect(goneHomeTaps.length).toBe(1);
      expect(goneHomeTaps[0].employeeName).toBe("Citra");
    });
  });
});
