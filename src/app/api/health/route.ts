import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

function hasValidHealthToken(req: NextRequest): boolean {
  const expected = process.env.HEALTH_CHECK_TOKEN?.trim();
  if (!expected) return false;
  const provided = req.headers.get("x-health-token")?.trim() || "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  try {
    const startTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - startTime;

    if (!hasValidHealthToken(req)) {
      return NextResponse.json({ status: "ok" }, { status: 200 });
    }

    const latestDevice = await prisma.device.findFirst({
      orderBy: { lastSeenAt: "desc" },
      select: { sn: true, lastSeenAt: true, status: true },
    });

    return NextResponse.json(
      {
        status: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        database: {
          connected: true,
          latencyMs: dbLatencyMs,
        },
        deviceActivity: {
          lastSeenAt: latestDevice?.lastSeenAt ?? null,
          deviceStatus: latestDevice?.status ?? "NO_DEVICE",
        },
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error({ err: error }, "Health check failed");
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
