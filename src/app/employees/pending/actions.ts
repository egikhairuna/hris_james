"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AdmsIngestService } from "@/server/adms/ingest";
import { AdmsCommandService } from "@/server/adms/command";
import { EmployeeStatus, UserRole } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { requireSession, requireRole } from "@/lib/auth-guard";

export async function getPendingEmployeesData() {
  await requireSession();
  try {
    // Ensure default department "JAMES BOOGIE" exists per Section 1
    let defaultDept = await prisma.department.findUnique({
      where: { name: "JAMES BOOGIE" },
    });

    if (!defaultDept) {
      defaultDept = await prisma.department.create({
        data: {
          name: "JAMES BOOGIE",
          code: "JB",
        },
      });
    }

    const [pendingEmployees, ignoredEmployees, allDepartments, activeEmployees] = await Promise.all([
      prisma.employee.findMany({
        where: { status: EmployeeStatus.PENDING },
        orderBy: { createdAt: "desc" },
        include: {
          department: true,
        },
      }),
      prisma.employee.findMany({
        where: { status: EmployeeStatus.INACTIVE, leftAt: null },
        orderBy: { updatedAt: "desc" },
        include: {
          department: true,
        },
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
      }),
      prisma.employee.findMany({
        where: { status: EmployeeStatus.ACTIVE },
        orderBy: { name: "asc" },
        select: { id: true, pin: true, name: true },
      }),
    ]);

    // Single grouped query for pending employees (eliminates 3N queries per row)
    const pendingPins = pendingEmployees.map((e) => e.pin);
    const pendingPunchStats = await prisma.punch.groupBy({
      by: ["pin"],
      where: { pin: { in: pendingPins } },
      _count: { _all: true },
      _min: { punchTime: true },
      _max: { punchTime: true },
    });

    const pendingStatsMap = new Map(
      pendingPunchStats.map((ps) => [
        ps.pin,
        {
          count: ps._count._all,
          firstSeen: ps._min.punchTime?.toISOString() ?? null,
          lastSeen: ps._max.punchTime?.toISOString() ?? null,
        },
      ])
    );

    const pendingWithStats = pendingEmployees.map((emp) => {
      const stat = pendingStatsMap.get(emp.pin);
      return {
        id: emp.id,
        pin: emp.pin,
        name: emp.name,
        departmentId: emp.departmentId,
        departmentName: emp.department?.name ?? null,
        createdAt: emp.createdAt.toISOString(),
        punchCount: stat?.count ?? 0,
        firstSeen: stat?.firstSeen ?? null,
        lastSeen: stat?.lastSeen ?? null,
      };
    });

    // Single grouped query for ignored employees
    const ignoredPins = ignoredEmployees.map((e) => e.pin);
    const ignoredPunchStats = await prisma.punch.groupBy({
      by: ["pin"],
      where: { pin: { in: ignoredPins } },
      _count: { _all: true },
      _min: { punchTime: true },
      _max: { punchTime: true },
    });

    const ignoredStatsMap = new Map(
      ignoredPunchStats.map((ps) => [
        ps.pin,
        {
          count: ps._count._all,
          firstSeen: ps._min.punchTime?.toISOString() ?? null,
          lastSeen: ps._max.punchTime?.toISOString() ?? null,
        },
      ])
    );

    const ignoredWithStats = ignoredEmployees.map((emp) => {
      const stat = ignoredStatsMap.get(emp.pin);
      return {
        id: emp.id,
        pin: emp.pin,
        name: emp.name,
        departmentId: emp.departmentId,
        departmentName: emp.department?.name ?? null,
        createdAt: emp.createdAt.toISOString(),
        punchCount: stat?.count ?? 0,
        firstSeen: stat?.firstSeen ?? null,
        lastSeen: stat?.lastSeen ?? null,
      };
    });

    return {
      pendingEmployees: pendingWithStats,
      ignoredEmployees: ignoredWithStats,
      departments: allDepartments.map((d) => ({ id: d.id, name: d.name })),
      activeEmployees,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch pending employees data");
    return {
      pendingEmployees: [],
      departments: [],
      activeEmployees: [],
      error: "Gagal memuat data antrean persetujuan karyawan.",
    };
  }
}

export async function approvePendingEmployee(
  employeeId: string,
  formData: {
    name: string;
    employeeNo?: string;
    departmentId?: string;
    jobTitle?: string;
    joinedAt?: string;
  }
) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
    });

    if (!employee) {
      return { success: false, backfilledDays: 0, error: "Karyawan tidak ditemukan." };
    }

    const employeeNo = (formData.employeeNo?.trim() || employee.pin).trim();
    if (!employeeNo) {
      return { success: false, backfilledDays: 0, error: "Nomor Induk wajib diisi saat aktivasi karyawan." };
    }

    const existingEmpNo = await prisma.employee.findFirst({
      where: {
        employeeNo,
        id: { not: employeeId },
      },
    });
    if (existingEmpNo) {
      return {
        success: false,
        backfilledDays: 0,
        error: `Nomor Induk ${employeeNo} sudah digunakan oleh karyawan lain (${existingEmpNo.name}).`,
      };
    }

    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: {
        name: formData.name.trim(),
        employeeNo,
        departmentId: formData.departmentId || null,
        jobTitle: formData.jobTitle?.trim() || null,
        status: EmployeeStatus.ACTIVE,
        joinedAt: formData.joinedAt ? new Date(formData.joinedAt) : new Date(),
      },
    });

    // Record audit log entry
    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "APPROVE_EMPLOYEE",
        entityType: "Employee",
        entityId: employeeId,
        details: { name: updated.name, pin: updated.pin, employeeNo: updated.employeeNo },
      },
    });

    // Backfill historical attendance records from stored punches
    let backfilledDays = 0;
    try {
      backfilledDays = await AdmsIngestService.backfillEmployeeAttendance(employeeId);
    } catch (backfillErr) {
      logger.error({ backfillErr, employeeId }, "Attendance backfill encountered error");
    }

    logger.info({ employeeId, pin: updated.pin, employeeNo: updated.employeeNo, backfilledDays }, "Approved employee and backfilled attendance");

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/attendance");
    revalidatePath("/");

    return { success: true, backfilledDays, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, employeeId }, "Failed to approve employee");
    return { success: false, backfilledDays: 0, error: isAuthErr ? (err as Error).message : "Gagal menyetujui karyawan." };
  }
}

export async function mergePendingEmployee(
  pendingId: string,
  targetEmployeeId: string
) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const pending = await prisma.employee.findUnique({
      where: { id: pendingId },
      include: { pinAliases: true },
    });

    const target = await prisma.employee.findUnique({
      where: { id: targetEmployeeId },
      include: { pinAliases: true },
    });

    if (!pending || !target) {
      return { success: false, error: "Karyawan tidak ditemukan." };
    }

    const migratedPins = [pending.pin, ...pending.pinAliases.map((a) => a.pin)];

    // Atomically create PIN alias and clean up pending record without rewriting Punch.pin
    await prisma.$transaction(async (tx) => {
      // Re-link any existing aliases from pending to target
      if (pending.pinAliases.length > 0) {
        await tx.employeePinAlias.updateMany({
          where: { employeeId: pendingId },
          data: { employeeId: targetEmployeeId },
        });
      }

      // Upsert alias for the pending employee's primary PIN
      await tx.employeePinAlias.upsert({
        where: { pin: pending.pin },
        create: {
          pin: pending.pin,
          employeeId: targetEmployeeId,
        },
        update: {
          employeeId: targetEmployeeId,
        },
      });

      // Delete the pending employee record
      await tx.employee.delete({
        where: { id: pendingId },
      });

      await tx.auditLog.create({
        data: {
          userId: session.user.id,
          action: "MERGE_EMPLOYEE",
          entityType: "Employee",
          entityId: targetEmployeeId,
          details: {
            sourcePin: pending.pin,
            targetPin: target.pin,
            sourceEmployeeId: pendingId,
            migratedPins,
          },
        },
      });
    });

    // Re-run backfill on target employee (reads punches across target.pin AND all pinAliases)
    const backfilledDays = await AdmsIngestService.backfillEmployeeAttendance(target.id);

    logger.info(
      { pendingPin: pending.pin, targetPin: target.pin, backfilledDays },
      "Merged pending employee into target employee via PIN alias"
    );

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/attendance");
    revalidatePath("/");

    return { success: true, backfilledDays, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, pendingId, targetEmployeeId }, "Failed to merge employee");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal menggabungkan karyawan." };
  }
}

export async function ignorePendingEmployee(employeeId: string) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    await prisma.employee.update({
      where: { id: employeeId },
      data: { status: EmployeeStatus.INACTIVE },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "IGNORE_EMPLOYEE",
        entityType: "Employee",
        entityId: employeeId,
      },
    });

    logger.info({ employeeId }, "Marked pending employee as INACTIVE (ignored)");

    revalidatePath("/employees/pending");
    return { success: true, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, employeeId }, "Failed to ignore employee");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal mengabaikan karyawan." };
  }
}

export async function restorePendingEmployee(employeeId: string) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const updated = await prisma.employee.update({
      where: { id: employeeId },
      data: { status: EmployeeStatus.PENDING },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "RESTORE_EMPLOYEE",
        entityType: "Employee",
        entityId: employeeId,
        details: { name: updated.name, pin: updated.pin },
      },
    });

    logger.info({ employeeId }, "Restored ignored employee back to PENDING queue");

    revalidatePath("/employees/pending");
    return { success: true, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, employeeId }, "Failed to restore employee");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal memulihkan karyawan." };
  }
}

export async function deleteIgnoredEmployee(employeeId: string) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const existing = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (!existing) {
      return { success: false, error: "Data pengguna tidak ditemukan." };
    }
    if (existing.status !== EmployeeStatus.INACTIVE) {
      return { success: false, error: "Hanya pengguna di daftar Diabaikan yang dapat dihapus di sini." };
    }

    await prisma.employee.delete({ where: { id: employeeId } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "DELETE_IGNORED_EMPLOYEE",
        entityType: "Employee",
        entityId: existing.id,
        details: { name: existing.name, pin: existing.pin },
      },
    });

    logger.info({ employeeId, pin: existing.pin, name: existing.name }, "Permanently deleted ignored employee");

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    return { success: true, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err, employeeId }, "Failed to delete ignored employee");
    return { success: false, error: isAuthErr ? (err as Error).message : "Gagal menghapus pengguna secara permanen." };
  }
}

export interface BulkApproveInputItem {
  id: string;
  employeeNo?: string;
  name?: string;
  departmentId?: string;
  jobTitle?: string;
  joinedAt?: string;
}

export async function bulkApprovePendingEmployees(
  items: (string | BulkApproveInputItem)[],
  defaultDepartmentId?: string
) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    let approvedCount = 0;
    const errors: string[] = [];

    for (const rawItem of items) {
      const item: BulkApproveInputItem =
        typeof rawItem === "string" ? { id: rawItem } : rawItem;

      const emp = await prisma.employee.findUnique({ where: { id: item.id } });
      if (!emp) continue;

      const employeeNo = (item.employeeNo?.trim() || emp.employeeNo || emp.pin).trim();
      const name = item.name?.trim() || emp.name;
      const deptId = item.departmentId || defaultDepartmentId || emp.departmentId;
      const joinedAtDate = item.joinedAt ? new Date(item.joinedAt) : emp.joinedAt || new Date();

      // Check unique employeeNo across database
      const existing = await prisma.employee.findFirst({
        where: {
          employeeNo,
          id: { not: item.id },
        },
      });

      if (existing) {
        errors.push(`Nomor Induk ${employeeNo} sudah digunakan oleh ${existing.name}.`);
        continue;
      }

      await prisma.employee.update({
        where: { id: item.id },
        data: {
          name,
          employeeNo,
          departmentId: deptId || null,
          jobTitle: item.jobTitle !== undefined ? (item.jobTitle?.trim() || null) : emp.jobTitle,
          status: EmployeeStatus.ACTIVE,
          joinedAt: joinedAtDate,
        },
      });

      try {
        await AdmsIngestService.backfillEmployeeAttendance(item.id);
      } catch (backfillErr) {
        logger.error({ backfillErr, id: item.id }, "Backfill error during bulk approval");
      }
      approvedCount++;
    }

    if (approvedCount > 0) {
      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "BULK_APPROVE_EMPLOYEES",
          entityType: "Employee",
          details: { approvedCount, itemsTotal: items.length },
        },
      });
    }

    logger.info({ approvedCount }, "Completed bulk approval of pending employees");

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/attendance");
    revalidatePath("/");

    return {
      success: errors.length === 0,
      approvedCount,
      error: errors.length > 0 ? errors.join("; ") : null,
    };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err }, "Failed bulk approval");
    return { success: false, approvedCount: 0, error: isAuthErr ? (err as Error).message : "Gagal melakukan persetujuan massal." };
  }
}

/**
 * Dispatches command to all active ADMS devices to upload their registered user list (USERINFO).
 * Also processes any recently received OPERLOG/USERINFO payload.
 */
export async function syncUsersFromDevice(): Promise<{
  success: boolean;
  message: string;
  error?: string | null;
}> {
  const session = await requireRole(UserRole.ADMIN, UserRole.HR);

  try {
    const activeDevices = await prisma.device.findMany({
      where: { status: "ACTIVE" },
    });

    if (activeDevices.length === 0) {
      return {
        success: false,
        message: "Tidak ada mesin absensi yang berstatus AKTIF saat ini.",
        error: "NO_ACTIVE_DEVICE",
      };
    }

    // Process any recent raw requests containing USER data
    const recentRawRequests = await prisma.deviceRawRequest.findMany({
      where: {
        path: "/iclock/cdata",
        rawBody: { contains: "Name=" },
      },
      orderBy: { receivedAt: "desc" },
      take: 5,
    });

    for (const rawReq of recentRawRequests) {
      if (rawReq.sn && rawReq.rawBody) {
        await AdmsIngestService.ingestUserInfo(rawReq.sn, rawReq.rawBody);
      }
    }

    // Enqueue command for future/active updates
    for (const dev of activeDevices) {
      await AdmsCommandService.requestUserList(dev.id);
    }

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/devices");

    return {
      success: true,
      message: `Sinkronisasi berhasil! Perintah tarik data telah dikirim ke ${activeDevices.length} terminal aktif.`,
    };
  } catch (err: unknown) {
    const isAuthErr =
      err instanceof Error &&
      (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err }, "Failed to sync users from device");
    return {
      success: false,
      message: "Gagal mengirim perintah sinkronisasi ke mesin absensi.",
      error: isAuthErr ? (err as Error).message : "SERVER_ERROR",
    };
  }
}

