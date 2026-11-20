"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AdmsCommandService } from "@/server/adms/command";
import { DeviceStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";

export async function getDevicesData() {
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

export async function approveDevice(deviceId: string) {
  try {
    const updated = await prisma.device.update({
      where: { id: deviceId },
      data: { status: DeviceStatus.ACTIVE },
    });

    logger.info({ deviceId, sn: updated.sn }, "Device approved to ACTIVE");
    revalidatePath("/devices");
    revalidatePath("/");
    return { success: true, error: null };
  } catch (err) {
    logger.error({ err, deviceId }, "Failed to approve device");
    return { success: false, error: "Gagal menyetujui perangkat." };
  }
}

export async function updateDevice(
  deviceId: string,
  formData: { name: string; timezone: string }
) {
  try {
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
  } catch (err) {
    logger.error({ err, deviceId }, "Failed to update device");
    return { success: false, error: "Gagal memperbarui perangkat." };
  }
}

export async function requestUserListFromDevice(deviceId: string) {
  try {
    const cmdId = await AdmsCommandService.requestUserList(deviceId);
    logger.info({ deviceId, cmdId }, "Dispatched requestUserList command");
    revalidatePath("/devices");
    return { success: true, cmdId, error: null };
  } catch (err) {
    logger.error({ err, deviceId }, "Failed to queue user list command");
    return { success: false, error: "Gagal mengirimkan perintah ke perangkat." };
  }
}

export async function getIngestErrors(limit = 50, snFilter?: string) {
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
