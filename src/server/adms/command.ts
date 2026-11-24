// ADMS Device Command Queue Service
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AdmsCommandItem } from "./types";

export class AdmsCommandService {
  /**
   * Enqueues a command for a target device.
   */
  static async enqueueCommand(deviceId: string, command: string): Promise<string> {
    const cmd = await prisma.deviceCommand.create({
      data: {
        deviceId,
        command,
        status: "PENDING",
      },
    });

    logger.info({ deviceId, commandId: cmd.id, command }, "Enqueued device command");
    return cmd.id;
  }

  /**
   * Enqueues the standard 'request user list' command (DATA QUERY USERINFO).
   */
  static async requestUserList(deviceId: string): Promise<string> {
    // Official ZKTeco PUSH protocol command for querying all user PINs and names
    return this.enqueueCommand(deviceId, "DATA QUERY USERINFO");
  }

  /**
   * Fetches the next pending command for a device by its serial number.
   */
  static async getNextPendingCommand(sn: string): Promise<AdmsCommandItem | null> {
    const device = await prisma.device.findUnique({
      where: { sn },
      select: { id: true, status: true },
    });

    if (!device || device.status !== "ACTIVE") {
      return null;
    }

    const nextCmd = await prisma.deviceCommand.findFirst({
      where: {
        deviceId: device.id,
        status: "PENDING",
      },
      orderBy: { createdAt: "asc" },
    });

    if (!nextCmd) {
      return null;
    }

    // Mark as SENT
    await prisma.deviceCommand.update({
      where: { id: nextCmd.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
      },
    });

    return {
      id: nextCmd.id,
      command: nextCmd.command,
    };
  }

  /**
   * Records the result of a command reported back by the device via /iclock/devicecmd.
   */
  static async recordCommandResult(sn: string, rawBody: string | null): Promise<void> {
    if (!rawBody) return;

    // Typical shape: ID=xxx&Return=0&CMD=DATA USER
    const params = new URLSearchParams(rawBody.trim());
    const cmdId = params.get("ID");
    const returnCode = params.get("Return");

    if (cmdId) {
      const isSuccess = returnCode === "0";
      await prisma.deviceCommand.updateMany({
        where: { id: cmdId },
        data: {
          status: isSuccess ? "SUCCESS" : "FAILED",
          result: rawBody,
          completedAt: new Date(),
        },
      });
      logger.info({ sn, cmdId, returnCode }, "Updated device command execution result");
    }
  }
}
