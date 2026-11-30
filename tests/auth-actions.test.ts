import { describe, it, expect, vi, beforeEach } from "vitest";
import { approveDevice, updateDevice } from "@/app/devices/actions";
import { approvePendingEmployee, ignorePendingEmployee } from "@/app/employees/pending/actions";
import { createManualAdjustment } from "@/app/attendance/actions";
import { saveShift } from "@/app/schedules/actions";
import { updateSystemSettings, createUserAccount } from "@/app/settings/actions";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("next/server", () => ({
  connection: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    device: { update: vi.fn() },
    employee: { update: vi.fn() },
    attendanceDay: { findUnique: vi.fn(), update: vi.fn() },
    adjustment: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    shift: { create: vi.fn(), update: vi.fn() },
    setting: { upsert: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn() },
  },
}));

describe("Server Actions Security & Role Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Unauthenticated Access Rejection", () => {
    beforeEach(() => {
      vi.mocked(auth.api.getSession).mockResolvedValue(null as never);
    });

    it("rejects approveDevice when unauthenticated", async () => {
      const res = await approveDevice("dev_123");
      expect(res.success).toBe(false);
      expect(res.error).toContain("UNAUTHORIZED");
    });

    it("rejects approvePendingEmployee when unauthenticated", async () => {
      const res = await approvePendingEmployee("emp_123", { name: "Test" });
      expect(res.success).toBe(false);
      expect(res.error).toContain("UNAUTHORIZED");
    });

    it("rejects createManualAdjustment when unauthenticated", async () => {
      await expect(
        createManualAdjustment({
          attendanceDayId: "att_123",
          employeeId: "emp_123",
          dateStr: "2026-09-01",
          field: "firstIn",
          newValue: "09:00",
          reason: "Penyesuaian kehadiran resmi",
        })
      ).rejects.toThrow("UNAUTHORIZED");
    });

    it("rejects saveShift when unauthenticated", async () => {
      const res = await saveShift({
        code: 1,
        name: "Shift Pagi",
        startTime: "09:00",
        endTime: "18:00",
        workMinutes: 540,
      });
      expect(res.success).toBe(false);
      expect(res.error).toBeDefined();
    });

    it("rejects updateSystemSettings when unauthenticated", async () => {
      const res = await updateSystemSettings({
        timezone: "Asia/Jakarta",
        graceMinutes: 5,
        duplicateWindowSec: 60,
        overtimeEnabled: false,
      });
      expect(res.success).toBe(false);
      expect(res.error).toContain("UNAUTHORIZED");
    });

    it("rejects createUserAccount when unauthenticated", async () => {
      const res = await createUserAccount({
        name: "Baru",
        email: "baru@test.com",
        role: "HR",
        password: "password12345",
      });
      expect(res.success).toBe(false);
      expect(res.error).toContain("UNAUTHORIZED");
    });
  });

  describe("VIEWER Role Mutation Blocking", () => {
    beforeEach(() => {
      vi.mocked(auth.api.getSession).mockResolvedValue({
        user: {
          id: "usr_viewer_1",
          name: "Staf Viewer",
          email: "viewer@hris.local",
          role: "VIEWER",
          image: null,
        },
        session: {
          id: "sess_v",
          userId: "usr_viewer_1",
          expiresAt: new Date(Date.now() + 3600000),
          token: "tok_v",
        },
      } as never);
    });

    it("blocks approveDevice for VIEWER", async () => {
      const res = await approveDevice("dev_123");
      expect(res.success).toBe(false);
      expect(res.error).toContain("FORBIDDEN");
    });

    it("blocks approvePendingEmployee for VIEWER", async () => {
      const res = await approvePendingEmployee("emp_123", { name: "Test" });
      expect(res.success).toBe(false);
      expect(res.error).toContain("FORBIDDEN");
    });

    it("blocks ignorePendingEmployee for VIEWER", async () => {
      const res = await ignorePendingEmployee("emp_123");
      expect(res.success).toBe(false);
      expect(res.error).toContain("FORBIDDEN");
    });

    it("blocks createManualAdjustment for VIEWER", async () => {
      await expect(
        createManualAdjustment({
          attendanceDayId: "att_123",
          employeeId: "emp_123",
          dateStr: "2026-09-01",
          field: "firstIn",
          newValue: "09:00",
          reason: "Koreksi jam masuk dinas",
        })
      ).rejects.toThrow("FORBIDDEN");
    });

    it("blocks updateSystemSettings for VIEWER", async () => {
      const res = await updateSystemSettings({
        timezone: "Asia/Jakarta",
        graceMinutes: 5,
        duplicateWindowSec: 60,
        overtimeEnabled: false,
      });
      expect(res.success).toBe(false);
      expect(res.error).toContain("FORBIDDEN");
    });
  });
});
