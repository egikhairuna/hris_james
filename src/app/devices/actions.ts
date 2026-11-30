"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AdmsCommandService } from "@/server/adms/command";
import { AdmsReconcileService } from "@/server/adms/reconcile";
import { DeviceStatus, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession, requireRole } from "@/lib/auth-guard";

export async function getDevicesData() {
  await requireSession();
  try {
    const devices = await prisma.device.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            punches: true,
            rawRequests: true,
            ingestErrors: true,
          },
        },
      },
    });

    const pendingCount = devices.filter((d) => d.status === DeviceStatus.PENDING).length;

    return { devices, pendingCount, error: null };
  } catch (err) {
    logger.error({ err }, "Failed to fetch devices");
    return { devices: [], pendingCount: 0, error: "Gagal memuat data perangkat." };
  }
}

export async function getRawRequests(limit = 50, snFilter?: string) {
  await requireRole(UserRole.ADMIN);
  try {
    const whereClause: { sn?: string } = {};
    if (snFilter && snFilter !== "ALL") {
      whereClause.sn = snFilter;
    }

    const rawRequests = await prisma.deviceRawRequest.findMany({
      where: whereClause,
      take: limit,
      orderBy: { receivedAt: "desc" },
    });

    return { rawRequests, error: null };
  } catch (err) {
    logger.error({ err }, "Failed to fetch raw requests");
    return { rawRequests: [], error: "Gagal memuat log raw telemetry." };
  }
}

export async function getPendingDeviceBannerStatus(): Promise<{
  hasPending: boolean;
  pendingDevice: { id: string; sn: string; name: string } | null;
}> {
  try {
    await requireRole(UserRole.ADMIN, UserRole.HR);
    const pendingDevice = await prisma.device.findFirst({
      where: { status: DeviceStatus.PENDING },
      orderBy: { createdAt: "desc" },
      select: { id: true, sn: true, name: true },
    });

    return {
      hasPending: pendingDevice !== null,
      pendingDevice,
    };
  } catch {
    return { hasPending: false, pendingDevice: null };
  }
}

export async function approveDevice(deviceId: string) {
  try {
    await requireRole(UserRole.ADMIN);
    const updated = await prisma.device.update({
      where: { id: deviceId },
      data: { status: DeviceStatus.ACTIVE },
    });

    // Run reconciliation job for stored punches and USERINFO
    let reconcileResult = { createdPendingCount: 0, recomputedActiveCount: 0 };
    try {
      reconcileResult = await AdmsReconcileService.reconcileDeviceData(deviceId);
    } catch (reconcileErr) {
      logger.error({ reconcileErr, deviceId }, "Error during device reconciliation");
    }

    logger.info({ deviceId, sn: updated.sn, reconcileResult }, "Device approved to ACTIVE and reconciled");
    revalidatePath("/devices");
    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, deviceId }, "Failed to approve device");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal menyetujui perangkat." };
  }
}

export async function updateDevice(
  deviceId: string,
  formData: { name: string; timezone: string }
) {
  try {
    await requireRole(UserRole.ADMIN);
    await prisma.device.update({
      where: { id: deviceId },
      data: {
        name: formData.name.trim(),
        timezone: formData.timezone.trim(),
      },
    });

    logger.info({ deviceId }, "Updated device details");
    revalidatePath("/devices");
    return { success: true, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, deviceId }, "Failed to update device");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal memperbarui perangkat." };
  }
}

export async function requestUserListFromDevice(deviceId: string) {
  try {
    await requireRole(UserRole.ADMIN);
    const cmdId = await AdmsCommandService.requestUserList(deviceId);
    logger.info({ deviceId, cmdId }, "Dispatched requestUserList command");
    revalidatePath("/devices");
    return { success: true, cmdId, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, deviceId }, "Failed to queue user list command");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal mengirimkan perintah ke perangkat." };
  }
}

export async function getIngestErrors(limit = 50, snFilter?: string) {
  await requireRole(UserRole.ADMIN);
  try {
    const whereClause: { sn?: string } = {};
    if (snFilter && snFilter !== "ALL") {
      whereClause.sn = snFilter;
    }

    const ingestErrors = await prisma.ingestError.findMany({
      where: whereClause,
      take: limit,
      orderBy: { occurredAt: "desc" },
    });

    return { ingestErrors, error: null };
  } catch (err) {
    logger.error({ err }, "Failed to fetch ingest errors");
    return { ingestErrors: [], error: "Gagal memuat log error ingest." };
  }
}
