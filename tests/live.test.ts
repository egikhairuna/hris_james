import { describe, it, expect } from "vitest";
import {
  publishLiveEvent,
  getBufferedEventsSince,
  subscribeLiveEvents,
  LiveEvent,
} from "@/server/live/events";

describe("Live Event Broker (SSE)", () => {
  it("publishes live event and notifies active subscribers", () => {
    const received: LiveEvent[] = [];
    const unsubscribe = subscribeLiveEvents((evt) => {
      received.push(evt);
    });

    const published = publishLiveEvent("TAP", { pin: "22090011", sn: "TEST_DEVICE" });

    expect(received.length).toBeGreaterThanOrEqual(1);
    const last = received[received.length - 1];
    expect(last.id).toBe(published.id);
    expect(last.type).toBe("TAP");
    expect((last.data as { pin: string }).pin).toBe("22090011");

    unsubscribe();

    // Verify subscriber is removed
    publishLiveEvent("PING", { ping: true });
    expect(received.filter((e) => e.type === "PING").length).toBe(0);
  });

  it("replays buffered events since Last-Event-ID", () => {
    const evt1 = publishLiveEvent("TAP", { seq: 1 });
    const evt2 = publishLiveEvent("TAP", { seq: 2 });
    const evt3 = publishLiveEvent("TAP", { seq: 3 });

    const replayed = getBufferedEventsSince(evt1.id);
    expect(replayed.length).toBeGreaterThanOrEqual(2);
    expect(replayed[0].id).toBe(evt2.id);
    expect(replayed[1].id).toBe(evt3.id);
  });

  it("returns empty array for invalid or unknown Last-Event-ID", () => {
    const replayed = getBufferedEventsSince("non_existent_id");
    expect(replayed).toEqual([]);
  });

  it("returns empty array when Last-Event-ID is null or empty", () => {
    expect(getBufferedEventsSince(null)).toEqual([]);
    expect(getBufferedEventsSince("")).toEqual([]);
  });
});
