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

  const responseStream = new TransformStream();
  const writer = responseStream.writable.getWriter();
  const encoder = new TextEncoder();

  let isClosed = false;

  const sendEvent = async (event: LiveEvent) => {
    if (isClosed) return;
    try {
      const payload = `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
      await writer.write(encoder.encode(payload));
    } catch {
      isClosed = true;
    }
  };

  const sendComment = async (comment: string) => {
    if (isClosed) return;
    try {
      await writer.write(encoder.encode(`: ${comment}\n\n`));
    } catch {
      isClosed = true;
    }
  };

  // Replay buffered events if Last-Event-ID was supplied
  if (lastEventId) {
    const replayEvents = getBufferedEventsSince(lastEventId);
    for (const evt of replayEvents) {
      await sendEvent(evt);
    }
  }

  // Initial connection acknowledgement
  await sendEvent({
    id: `conn_${Date.now()}`,
    type: "PING",
    data: { connected: true, serverTime: new Date().toISOString() },
    timestamp: new Date().toISOString(),
  });

  // Subscribe to live events
  const unsubscribe = subscribeLiveEvents(async (event) => {
    await sendEvent(event);
  });

  // Keep-alive ping interval (20 seconds)
  const pingInterval = setInterval(async () => {
    if (isClosed) {
      clearInterval(pingInterval);
      return;
    }
    await sendComment("ping");
  }, 20000);

  // Clean up on disconnect
  req.signal.addEventListener("abort", () => {
    isClosed = true;
    clearInterval(pingInterval);
    unsubscribe();
    writer.close().catch(() => {});
  });

  return new Response(responseStream.readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
