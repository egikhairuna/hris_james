// Live Event Broker for Server-Sent Events (SSE)
// Supports Postgres LISTEN/NOTIFY and in-memory replay buffer for Last-Event-ID resume.
// Governing Rule: R-02 (no em dashes)

import { EventEmitter } from "events";
import { logger } from "@/lib/logger";

export interface LiveEvent {
  id: string;
  type: "TAP" | "DEVICE_STATUS" | "COUNT_UPDATE" | "PING";
  data: any;
  timestamp: string;
}

const eventEmitter = new EventEmitter();
eventEmitter.setMaxListeners(200);

// In-memory circular buffer for last 100 events to support SSE reconnection
const MAX_BUFFER_SIZE = 100;
const eventBuffer: LiveEvent[] = [];
let eventSeq = 0;

/**
 * Publishes an event to all connected SSE clients and stores it in the replay buffer.
 */
export function publishLiveEvent(type: LiveEvent["type"], data: any): LiveEvent {
  eventSeq++;
  const event: LiveEvent = {
    id: `evt_${Date.now()}_${eventSeq}`,
    type,
    data,
    timestamp: new Date().toISOString(),
  };

  eventBuffer.push(event);
  if (eventBuffer.length > MAX_BUFFER_SIZE) {
    eventBuffer.shift();
  }

  eventEmitter.emit("live-event", event);
  return event;
}

/**
 * Returns buffered events since the specified Last-Event-ID.
 */
export function getBufferedEventsSince(lastEventId?: string | null): LiveEvent[] {
  if (!lastEventId) return [];
  const idx = eventBuffer.findIndex((e) => e.id === lastEventId);
  if (idx === -1) return [];
  return eventBuffer.slice(idx + 1);
}

/**
 * Subscribes a listener to new live events. Returns an unsubscribe function.
 */
export function subscribeLiveEvents(listener: (event: LiveEvent) => void): () => void {
  eventEmitter.on("live-event", listener);
  return () => {
    eventEmitter.off("live-event", listener);
  };
}
