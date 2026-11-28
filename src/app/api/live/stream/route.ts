// Server-Sent Events (SSE) Route Handler for Live Attendance Board
// Supports Last-Event-ID replay, real-time subscriber push, and keep-alive ping.
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { getBufferedEventsSince, subscribeLiveEvents, LiveEvent } from "@/server/live/events";
import { getCurrentSession } from "@/lib/auth-guard";

export async function GET(req: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return new Response(JSON.stringify({ error: "UNAUTHORIZED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const lastEventId =
    req.headers.get("last-event-id") || req.nextUrl.searchParams.get("lastEventId");

  let isClosed = false;
  let pingInterval: NodeJS.Timeout | null = null;
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const sendEvent = (event: LiveEvent) => {
        if (isClosed || req.signal.aborted) return;
        try {
          const payload = `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          isClosed = true;
        }
      };

      const sendComment = (comment: string) => {
        if (isClosed || req.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`: ${comment}\n\n`));
        } catch {
          isClosed = true;
        }
      };

      // Replay buffered events if Last-Event-ID was supplied
      if (lastEventId) {
        const replayEvents = getBufferedEventsSince(lastEventId);
        for (const evt of replayEvents) {
          sendEvent(evt);
        }
      }

      // Initial connection acknowledgement
      sendEvent({
        id: `conn_${Date.now()}`,
        type: "PING",
        data: { connected: true, serverTime: new Date().toISOString() },
        timestamp: new Date().toISOString(),
      });

      // Subscribe to live events
      unsubscribe = subscribeLiveEvents((event) => {
        sendEvent(event);
      });

      // Keep-alive ping interval (20 seconds)
      pingInterval = setInterval(() => {
        if (isClosed || req.signal.aborted) {
          if (pingInterval) clearInterval(pingInterval);
          return;
        }
        sendComment("ping");
      }, 20000);
    },
    cancel() {
      isClosed = true;
      if (pingInterval) clearInterval(pingInterval);
      if (unsubscribe) unsubscribe();
    },
  });

  // Clean up on client disconnect
  req.signal.addEventListener("abort", () => {
    isClosed = true;
    if (pingInterval) clearInterval(pingInterval);
    if (unsubscribe) unsubscribe();
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
