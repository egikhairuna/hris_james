"use server";

import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { hash } from "@node-rs/argon2";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { UserRole } from "@prisma/client";

export interface SystemSettingsState {
  timezone: string;
  graceMinutes: number;
  duplicateWindowSec: number;
  overtimeEnabled: boolean;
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

export async function getSettingsData(): Promise<{
  settings: SystemSettingsState;
  users: UserItem[];
  auditLogs: AuditItem[];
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
    const [settingsRows, usersRaw, logsRaw] = await Promise.all([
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

    return { settings, users, auditLogs, error: null };
  } catch (err: unknown) {
    logger.error({ err }, "Failed to fetch settings data from database");
    return {
      settings: defaultSettings,
      users: [],
      auditLogs: [],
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
    if (!data.password || data.password.length < 8) {
      return { success: false, error: "Kata sandi minimal 8 karakter" };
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
