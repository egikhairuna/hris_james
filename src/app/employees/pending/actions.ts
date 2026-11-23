"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { AdmsIngestService } from "@/server/adms/ingest";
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

    const [pendingEmployees, allDepartments, activeEmployees] = await Promise.all([
      prisma.employee.findMany({
        where: { status: EmployeeStatus.PENDING },
        orderBy: { createdAt: "desc" },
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

    // For each pending employee, fetch punch statistics (count, first seen, last seen)
    const pendingWithStats = await Promise.all(
      pendingEmployees.map(async (emp) => {
        const [punchCount, firstPunch, lastPunch] = await Promise.all([
          prisma.punch.count({
            where: { pin: emp.pin },
          }),
          prisma.punch.findFirst({
            where: { pin: emp.pin },
            orderBy: { punchTime: "asc" },
            select: { punchTime: true },
          }),
          prisma.punch.findFirst({
            where: { pin: emp.pin },
            orderBy: { punchTime: "desc" },
            select: { punchTime: true },
          }),
        ]);

        return {
          id: emp.id,
          pin: emp.pin,
          name: emp.name,
          departmentId: emp.departmentId,
          departmentName: emp.department?.name ?? null,
          createdAt: emp.createdAt.toISOString(),
          punchCount,
          firstSeen: firstPunch?.punchTime.toISOString() ?? null,
          lastSeen: lastPunch?.punchTime.toISOString() ?? null,
        };
      })
    );

    return {
      pendingEmployees: pendingWithStats,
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

export async function bulkApprovePendingEmployees(
  employeeIds: string[],
  defaultDepartmentId?: string
) {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    let approvedCount = 0;
    for (const id of employeeIds) {
      const emp = await prisma.employee.findUnique({ where: { id } });
      if (!emp) continue;

      const employeeNo = emp.employeeNo || emp.pin;

      await prisma.employee.update({
        where: { id },
        data: {
          status: EmployeeStatus.ACTIVE,
          employeeNo,
          departmentId: defaultDepartmentId || emp.departmentId,
          joinedAt: emp.joinedAt || new Date(),
        },
      });

      try {
        await AdmsIngestService.backfillEmployeeAttendance(id);
      } catch (backfillErr) {
        logger.error({ backfillErr, id }, "Backfill error during bulk approval");
      }
      approvedCount++;
    }

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "BULK_APPROVE_EMPLOYEES",
        entityType: "Employee",
        details: { approvedCount, employeeIds },
      },
    });

    logger.info({ approvedCount }, "Completed bulk approval of pending employees");

    revalidatePath("/employees/pending");
    revalidatePath("/employees");
    revalidatePath("/attendance");
    revalidatePath("/");

    return { success: true, approvedCount, error: null };
  } catch (err: unknown) {
    const isAuthErr = err instanceof Error && (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN"));
    logger.error({ err }, "Failed bulk approval");
    return { success: false, approvedCount: 0, error: isAuthErr ? (err as Error).message : "Gagal melakukan persetujuan massal." };
  }
}
