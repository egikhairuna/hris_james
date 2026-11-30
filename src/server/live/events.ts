// Live Event Broker for Server-Sent Events (SSE)
// Single-process globalThis singleton EventEmitter with 100-event replay buffer for Last-Event-ID resume.
// Note: Suitable for single-container deployment (Docker/VPS); horizontal multi-instance scaling would require Postgres LISTEN/NOTIFY or Redis pub/sub.
// Governing Rule: R-02 (no em dashes)

import { EventEmitter } from "events";

export interface LiveEvent {
  id: string;
  type: "TAP" | "DEVICE_STATUS" | "COUNT_UPDATE" | "PING";
  data: unknown;
  timestamp: string;
}

const MAX_BUFFER_SIZE = 100;

interface LiveBrokerState {
  emitter: EventEmitter;
  buffer: LiveEvent[];
  seq: number;
}

const globalForLiveBroker = globalThis as unknown as {
  __absensiLiveBroker?: LiveBrokerState;
};

function getBroker(): LiveBrokerState {
  if (!globalForLiveBroker.__absensiLiveBroker) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForLiveBroker.__absensiLiveBroker = {
      emitter,
      buffer: [],
      seq: 0,
    };
  }
  return globalForLiveBroker.__absensiLiveBroker;
}

/**
 * Publishes an event to all connected SSE clients and stores it in the replay buffer.
 */
export function publishLiveEvent(type: LiveEvent["type"], data: unknown): LiveEvent {
  const broker = getBroker();
  broker.seq++;
  const event: LiveEvent = {
    id: `evt_${Date.now()}_${broker.seq}`,
    type,
    data,
    timestamp: new Date().toISOString(),
  };

  broker.buffer.push(event);
  if (broker.buffer.length > MAX_BUFFER_SIZE) {
    broker.buffer.shift();
  }

  broker.emitter.emit("live-event", event);
  return event;
}

/**
 * Returns buffered events since the specified Last-Event-ID.
 */
export function getBufferedEventsSince(lastEventId?: string | null): LiveEvent[] {
  if (!lastEventId) return [];
  const broker = getBroker();
  const idx = broker.buffer.findIndex((e) => e.id === lastEventId);
  if (idx === -1) return [];
  return broker.buffer.slice(idx + 1);
}

/**
 * Subscribes a listener to new live events. Returns an unsubscribe function.
 */
export function subscribeLiveEvents(listener: (event: LiveEvent) => void): () => void {
  const broker = getBroker();
  broker.emitter.on("live-event", listener);
  return () => {
    broker.emitter.off("live-event", listener);
  };
}
