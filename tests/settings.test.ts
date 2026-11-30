import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getSettingsData,
  updateSystemSettings,
  createUserAccount,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  createHoliday,
  deleteHoliday,
} from "@/app/settings/actions";
import { prisma } from "@/lib/db";

vi.mock("@/lib/db", () => ({
  prisma: {
    setting: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    account: {
      create: vi.fn(),
    },
    department: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    holiday: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    auditLog: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth-guard", () => ({
  getCurrentSession: vi.fn().mockResolvedValue({
    user: { id: "usr_1", name: "Admin Utama", email: "admin@perusahaan.co.id", role: "ADMIN" },
    session: { id: "sess_1", userId: "usr_1" },
  }),
  requireSession: vi.fn().mockResolvedValue({
    user: { id: "usr_1", name: "Admin Utama", email: "admin@perusahaan.co.id", role: "ADMIN" },
    session: { id: "sess_1", userId: "usr_1" },
  }),
  requireRole: vi.fn().mockResolvedValue({
    user: { id: "usr_1", name: "Admin Utama", email: "admin@perusahaan.co.id", role: "ADMIN" },
    session: { id: "sess_1", userId: "usr_1" },
  }),
}));

describe("Settings Module & User Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retrieves system settings with defaults and maps audit logs", async () => {
    vi.mocked(prisma.setting.findMany).mockResolvedValueOnce([
      { key: "system_timezone", value: "Asia/Jakarta", description: "", updatedAt: new Date() },
      { key: "grace_minutes", value: "5", description: "", updatedAt: new Date() },
      { key: "duplicate_window_sec", value: "60", description: "", updatedAt: new Date() },
      { key: "overtime_enabled", value: "false", description: "", updatedAt: new Date() },
    ]);

    vi.mocked(prisma.user.findMany).mockResolvedValueOnce([
      {
        id: "usr_1",
        name: "Admin Utama",
        email: "admin@perusahaan.co.id",
        role: "ADMIN",
        createdAt: new Date("2026-09-01T08:00:00Z"),
        updatedAt: new Date("2026-09-01T08:00:00Z"),
        emailVerified: true,
        image: null,
      },
    ]);

    vi.mocked(prisma.auditLog.findMany).mockResolvedValueOnce([
      {
        id: "log_1",
        action: "UPDATE_SETTINGS",
        entityType: "Setting",
        entityId: "system",
        userId: "usr_1",
        details: { graceMinutes: 5 },
        ipAddress: null,
        occurredAt: new Date("2026-09-01T09:00:00Z"),
        user: { name: "Admin Utama", email: "admin@perusahaan.co.id" },
      } as never,
    ]);

    const data = await getSettingsData();
    expect(data.settings.timezone).toBe("Asia/Jakarta");
    expect(data.settings.graceMinutes).toBe(5);
    expect(data.settings.duplicateWindowSec).toBe(60);
    expect(data.settings.overtimeEnabled).toBe(false);

    expect(data.users).toHaveLength(1);
    expect(data.users[0].name).toBe("Admin Utama");

    expect(data.auditLogs).toHaveLength(1);
    expect(data.auditLogs[0].action).toBe("UPDATE_SETTINGS");
    expect(data.auditLogs[0].userName).toBe("Admin Utama");
  });

  it("returns default fallback when database connection fails", async () => {
    vi.mocked(prisma.setting.findMany).mockRejectedValueOnce(
      new Error("P1001: Can't reach database server at localhost:5432")
    );

    const data = await getSettingsData();
    expect(data.settings.timezone).toBe("Asia/Jakarta");
    expect(data.settings.graceMinutes).toBe(0);
    expect(data.settings.duplicateWindowSec).toBe(60);
    expect(data.settings.overtimeEnabled).toBe(false);
    expect(data.users).toEqual([]);
    expect(data.auditLogs).toEqual([]);
    expect(data.error).toContain("Koneksi ke database gagal");
  });

  it("updates system settings and creates an audit record", async () => {
    vi.mocked(prisma.setting.upsert).mockResolvedValue({} as never);
    vi.mocked(prisma.auditLog.create).mockResolvedValue({} as never);

    const updateResult = await updateSystemSettings({
      timezone: "Asia/Jakarta",
      graceMinutes: 10,
      duplicateWindowSec: 60,
      overtimeEnabled: true,
    });

    expect(updateResult.success).toBe(true);
    expect(prisma.setting.upsert).toHaveBeenCalledTimes(4);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "UPDATE_SETTINGS",
          entityType: "Setting",
        }),
      })
    );
  });

  it("rejects user creation with invalid parameters", async () => {
    // Empty name
    const res1 = await createUserAccount({
      name: "",
      email: "test@example.com",
      role: "VIEWER",
      password: "password123",
    });
    expect(res1.success).toBe(false);
    expect(res1.error).toContain("Nama");

    // Invalid email
    const res2 = await createUserAccount({
      name: "User Test",
      email: "not-an-email",
      role: "VIEWER",
      password: "password123",
    });
    expect(res2.success).toBe(false);
    expect(res2.error).toContain("email");

    // Short password
    const res3 = await createUserAccount({
      name: "User Test",
      email: "valid@example.com",
      role: "VIEWER",
      password: "short",
    });
    expect(res3.success).toBe(false);
    expect(res3.error).toContain("12 karakter");
  });

  it("creates user successfully when parameters are valid", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.user.create).mockResolvedValueOnce({
      id: "usr_new",
      name: "Budi Santoso",
      email: "budi@perusahaan.co.id",
      role: "HR",
      createdAt: new Date(),
      updatedAt: new Date(),
      emailVerified: false,
      image: null,
    });
    vi.mocked(prisma.auditLog.create).mockResolvedValueOnce({} as never);
    vi.mocked(prisma.account.create).mockResolvedValueOnce({} as never);

    const res = await createUserAccount({
      name: "Budi Santoso",
      email: "budi@perusahaan.co.id",
      role: "HR",
      password: "securepassword123",
    });

    expect(res.success).toBe(true);
    expect(prisma.user.create).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "CREATE_USER",
          entityType: "User",
          entityId: "usr_new",
        }),
      })
    );
  });

  it("creates and manages departments", async () => {
    vi.mocked(prisma.department.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.department.create).mockResolvedValueOnce({
      id: "dept_gd",
      name: "Graphic Design",
      code: "GD",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(prisma.auditLog.create).mockResolvedValueOnce({} as never);

    const res = await createDepartment({ name: "Graphic Design", code: "GD" });
    expect(res.success).toBe(true);
    expect(prisma.department.create).toHaveBeenCalledWith({
      data: {
        name: "Graphic Design",
        code: "GD",
      },
    });

    // Test reject duplicate department
    vi.mocked(prisma.department.findUnique).mockResolvedValueOnce({
      id: "dept_gd",
      name: "Graphic Design",
      code: "GD",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const dupRes = await createDepartment({ name: "Graphic Design" });
    expect(dupRes.success).toBe(false);
    expect(dupRes.error).toContain("sudah ada");
  });

  it("creates and manages national holidays", async () => {
    vi.mocked(prisma.holiday.create).mockResolvedValueOnce({
      id: "hol_1",
      date: new Date("2026-12-25T00:00:00.000Z"),
      name: "Hari Raya Natal",
      isNational: true,
      createdAt: new Date(),
    });

    const res = await createHoliday({ dateStr: "2026-12-25", name: "Hari Raya Natal" });
    expect(res.success).toBe(true);
    expect(res.holiday?.name).toBe("Hari Raya Natal");
    expect(res.holiday?.dateStr).toBe("2026-12-25");

    vi.mocked(prisma.holiday.findUnique).mockResolvedValueOnce({
      id: "hol_1",
      date: new Date("2026-12-25T00:00:00.000Z"),
      name: "Hari Raya Natal",
      isNational: true,
      createdAt: new Date(),
    });

    vi.mocked(prisma.holiday.delete).mockResolvedValueOnce({
      id: "hol_1",
      date: new Date("2026-12-25T00:00:00.000Z"),
      name: "Hari Raya Natal",
      isNational: true,
      createdAt: new Date(),
    });

    const delRes = await deleteHoliday("hol_1");
    expect(delRes.success).toBe(true);
  });
});
