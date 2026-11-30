"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { hash } from "@node-rs/argon2";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { validatePasswordStrength } from "@/lib/password-policy";
import { UserRole } from "@prisma/client";

export interface SystemSettingsState {
  timezone: string;
  graceMinutes: number;
  duplicateWindowSec: number;
  overtimeEnabled: boolean;
}

export interface DepartmentItem {
  id: string;
  name: string;
  code: string | null;
  employeeCount: number;
}

export interface UserItem {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "HR" | "VIEWER";
  createdAt: string;
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  userName: string | null;
  userEmail: string | null;
  details: string | null;
  occurredAt: string;
}

export interface HolidayItem {
  id: string;
  dateStr: string;
  name: string;
  isNational: boolean;
}

export async function getSettingsData(): Promise<{
  settings: SystemSettingsState;
  users: UserItem[];
  departments: DepartmentItem[];
  auditLogs: AuditItem[];
  holidays: HolidayItem[];
  error: string | null;
}> {
  await requireRole(UserRole.ADMIN);

  const defaultSettings: SystemSettingsState = {
    timezone: "Asia/Jakarta",
    graceMinutes: 0,
    duplicateWindowSec: 60,
    overtimeEnabled: false,
  };

  try {
    const [settingsRows, usersRaw, logsRaw, departmentsRaw, holidaysRaw] = await Promise.all([
      prisma.setting.findMany(),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.findMany({
        take: 50,
        orderBy: { occurredAt: "desc" },
        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: { employees: true },
          },
        },
      }),
      prisma.holiday.findMany({
        orderBy: { date: "asc" },
      }),
    ]);

    const settingsMap = new Map<string, string>();
    for (const s of settingsRows) {
      settingsMap.set(s.key, s.value);
    }

    const settings: SystemSettingsState = {
      timezone: settingsMap.get("system_timezone") ?? "Asia/Jakarta",
      graceMinutes: parseInt(settingsMap.get("grace_minutes") ?? "0", 10),
      duplicateWindowSec: parseInt(settingsMap.get("duplicate_window_sec") ?? "60", 10),
      overtimeEnabled: settingsMap.get("overtime_enabled") === "true",
    };

    const users: UserItem[] = usersRaw.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role as "ADMIN" | "HR" | "VIEWER",
      createdAt: u.createdAt.toISOString(),
    }));

    const departments: DepartmentItem[] = departmentsRaw.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      employeeCount: d._count.employees,
    }));

    const auditLogs: AuditItem[] = logsRaw.map((l) => ({
      id: l.id,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      userName: l.user?.name ?? null,
      userEmail: l.user?.email ?? null,
      details: l.details ? JSON.stringify(l.details) : null,
      occurredAt: l.occurredAt.toISOString(),
    }));

    const holidays: HolidayItem[] = (holidaysRaw || []).map((h: any) => ({
      id: h.id,
      dateStr: h.date.toISOString().slice(0, 10),
      name: h.name,
      isNational: h.isNational,
    }));

    return { settings, users, departments, auditLogs, holidays, error: null };
  } catch (err: unknown) {
    logger.error({ err }, "Failed to fetch settings data from database");
    return {
      settings: defaultSettings,
      users: [],
      departments: [],
      auditLogs: [],
      holidays: [],
      error: "Koneksi ke database gagal atau belum diinisialisasi. Menampilkan pengaturan default sistem.",
    };
  }
}

export async function updateSystemSettings(data: {
  timezone: string;
  graceMinutes: number;
  duplicateWindowSec: number;
  overtimeEnabled: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN);

    const pairs: [string, string, string][] = [
      ["system_timezone", data.timezone, "Zona waktu default sistem"],
      ["grace_minutes", String(Math.max(0, data.graceMinutes)), "Toleransi keterlambatan dalam menit"],
      ["duplicate_window_sec", String(Math.max(10, data.duplicateWindowSec)), "Jendela de-duplikasi tap dalam detik"],
      ["overtime_enabled", String(data.overtimeEnabled), "Status fitur lembur otomatis"],
    ];

    for (const [key, value, description] of pairs) {
      await prisma.setting.upsert({
        where: { key },
        update: { value, description },
        create: { key, value, description },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "UPDATE_SETTINGS",
        entityType: "Setting",
        entityId: "system",
        details: {
          timezone: data.timezone,
          graceMinutes: data.graceMinutes,
          duplicateWindowSec: data.duplicateWindowSec,
          overtimeEnabled: data.overtimeEnabled,
        },
      },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui pengaturan";
    return { success: false, error: msg };
  }
}

export async function createUserAccount(data: {
  name: string;
  email: string;
  role: "ADMIN" | "HR" | "VIEWER";
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN);

    const trimmedName = data.name.trim();
    const trimmedEmail = data.email.trim().toLowerCase();

    if (!trimmedName) {
      return { success: false, error: "Nama lengkap tidak boleh kosong" };
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return { success: false, error: "Format email tidak valid" };
    }
    const pwCheck = validatePasswordStrength(data.password);
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error || "Kata sandi tidak memenuhi syarat keamanan." };
    }

    const existing = await prisma.user.findUnique({
      where: { email: trimmedEmail },
    });
    if (existing) {
      return { success: false, error: "Email sudah digunakan oleh akun lain" };
    }

    const hashedPassword = await hash(data.password);

    const user = await prisma.user.create({
      data: {
        name: trimmedName,
        email: trimmedEmail,
        role: data.role,
      },
    });

    await prisma.account.create({
      data: {
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: hashedPassword,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "CREATE_USER",
        entityType: "User",
        entityId: user.id,
        details: {
          name: trimmedName,
          email: trimmedEmail,
          role: data.role,
        },
      },
    });

    revalidatePath("/settings");
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal membuat akun pengguna";
    return { success: false, error: msg };
  }
}

export async function createDepartment(data: {
  name: string;
  code?: string;
}): Promise<{
  success: boolean;
  department?: DepartmentItem;
  error?: string;
}> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const trimmedName = data.name.trim();
    const trimmedCode = data.code?.trim().toUpperCase() || null;

    if (!trimmedName) {
      return { success: false, error: "Nama departemen tidak boleh kosong." };
    }

    const existingName = await prisma.department.findUnique({
      where: { name: trimmedName },
    });
    if (existingName) {
      return { success: false, error: `Departemen dengan nama "${trimmedName}" sudah ada.` };
    }

    if (trimmedCode) {
      const existingCode = await prisma.department.findUnique({
        where: { code: trimmedCode },
      });
      if (existingCode) {
        return { success: false, error: `Kode departemen "${trimmedCode}" sudah digunakan.` };
      }
    }

    const dept = await prisma.department.create({
      data: {
        name: trimmedName,
        code: trimmedCode,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "CREATE_DEPARTMENT",
        entityType: "Department",
        entityId: dept.id,
        details: { name: trimmedName, code: trimmedCode },
      },
    });

    revalidatePath("/settings");
    revalidatePath("/employees");
    revalidatePath("/employees/pending");

    return {
      success: true,
      department: {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        employeeCount: 0,
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menambahkan departemen.";
    return { success: false, error: msg };
  }
}

export async function updateDepartment(data: {
  id: string;
  name: string;
  code?: string;
}): Promise<{
  success: boolean;
  department?: DepartmentItem;
  error?: string;
}> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const trimmedName = data.name.trim();
    const trimmedCode = data.code?.trim().toUpperCase() || null;

    if (!trimmedName) {
      return { success: false, error: "Nama departemen tidak boleh kosong." };
    }

    // Resolve target department by id, or fallback by code/name in case a synthetic id was sent
    let target = await prisma.department.findUnique({
      where: { id: data.id },
      include: { _count: { select: { employees: true } } },
    });

    if (!target && trimmedCode) {
      target = await prisma.department.findUnique({
        where: { code: trimmedCode },
        include: { _count: { select: { employees: true } } },
      });
    }

    if (!target) {
      target = await prisma.department.findFirst({
        where: { name: trimmedName },
        include: { _count: { select: { employees: true } } },
      });
    }

    if (!target) {
      return { success: false, error: "Departemen tidak ditemukan di dalam sistem." };
    }

    const existingName = await prisma.department.findFirst({
      where: { name: trimmedName, id: { not: target.id } },
    });
    if (existingName) {
      return { success: false, error: `Departemen dengan nama "${trimmedName}" sudah ada.` };
    }

    if (trimmedCode) {
      const existingCode = await prisma.department.findFirst({
        where: { code: trimmedCode, id: { not: target.id } },
      });
      if (existingCode) {
        return { success: false, error: `Kode departemen "${trimmedCode}" sudah digunakan.` };
      }
    }

    const dept = await prisma.department.update({
      where: { id: target.id },
      data: {
        name: trimmedName,
        code: trimmedCode,
      },
      include: {
        _count: { select: { employees: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "UPDATE_DEPARTMENT",
        entityType: "Department",
        entityId: dept.id,
        details: { name: trimmedName, code: trimmedCode },
      },
    });

    revalidatePath("/settings");
    revalidatePath("/employees");
    revalidatePath("/employees/pending");

    return {
      success: true,
      department: {
        id: dept.id,
        name: dept.name,
        code: dept.code,
        employeeCount: dept._count.employees,
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal memperbarui departemen.";
    return { success: false, error: msg };
  }
}

export async function deleteDepartment(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);

    let dept = await prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });

    if (!dept) {
      dept = await prisma.department.findFirst({
        where: { name: id },
        include: { _count: { select: { employees: true } } },
      });
    }

    if (!dept) {
      return { success: false, error: "Departemen tidak ditemukan." };
    }

    if (dept._count.employees > 0) {
      return {
        success: false,
        error: `Tidak dapat menghapus departemen yang masih memiliki ${dept._count.employees} karyawan. Pindahkan karyawan ke departemen lain terlebih dahulu.`,
      };
    }

    await prisma.department.delete({
      where: { id: dept.id },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "DELETE_DEPARTMENT",
        entityType: "Department",
        entityId: id,
        details: { name: dept.name },
      },
    });

    revalidatePath("/settings");
    revalidatePath("/employees");
    revalidatePath("/employees/pending");

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus departemen.";
    return { success: false, error: msg };
  }
}

export async function createHoliday(input: {
  dateStr: string;
  name: string;
}): Promise<{ success: boolean; holiday?: HolidayItem; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const name = input.name.trim();
    if (!name || name.length < 2) {
      return { success: false, error: "Nama hari libur wajib diisi (minimal 2 karakter)." };
    }
    const dObj = new Date(`${input.dateStr}T00:00:00.000Z`);
    if (isNaN(dObj.getTime())) {
      return { success: false, error: "Format tanggal tidak valid." };
    }

    const created = await prisma.holiday.create({
      data: {
        date: dObj,
        name,
        isNational: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "CREATE_HOLIDAY",
        entityType: "Holiday",
        entityId: created.id,
        details: { date: input.dateStr, name },
      },
    });

    revalidatePath("/settings");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return {
      success: true,
      holiday: {
        id: created.id,
        dateStr: created.date.toISOString().slice(0, 10),
        name: created.name,
        isNational: created.isNational,
      },
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menambahkan hari libur.";
    return { success: false, error: msg };
  }
}

export async function deleteHoliday(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireRole(UserRole.ADMIN, UserRole.HR);
    const existing = await prisma.holiday.findUnique({ where: { id } });
    if (!existing) {
      return { success: false, error: "Hari libur tidak ditemukan." };
    }

    await prisma.holiday.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        userId: session.user.id,
        action: "DELETE_HOLIDAY",
        entityType: "Holiday",
        entityId: id,
        details: { name: existing.name, date: existing.date.toISOString().slice(0, 10) },
      },
    });

    revalidatePath("/settings");
    revalidatePath("/reports");
    revalidatePath("/payroll");

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menghapus hari libur.";
    return { success: false, error: msg };
  }
}
