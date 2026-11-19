import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";

export async function GET() {
  try {
    const startTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - startTime;

    const latestDevice = await prisma.device.findFirst({
      orderBy: { lastSeenAt: "desc" },
      select: { sn: true, lastSeenAt: true, status: true },
    });

    return NextResponse.json(
      {
        status: "healthy",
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
    return NextResponse.json(
      {
        status: "unhealthy",
        error: "Database connection failed",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
