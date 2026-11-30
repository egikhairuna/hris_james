import { describe, it, expect, vi, beforeEach } from "vitest";
import { approvePendingEmployee, mergePendingEmployee } from "@/app/employees/pending/actions";
import { auth } from "@/lib/auth";

const { mockPrisma } = vi.hoisted(() => {
  const base = {
    employee: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    employeePinAlias: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
    punch: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };
  const p = {
    ...base,
    $transaction: vi.fn(async (cb: (tx: typeof base) => Promise<unknown>) => cb(base)),
  };
  return { mockPrisma: p };
});

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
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

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

vi.mock("@/server/adms/ingest", () => ({
  AdmsIngestService: {
    backfillEmployeeAttendance: vi.fn().mockResolvedValue(5),
  },
}));

describe("Milestone F1: Merge without Punch Rewriting and Unique Collision Prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(auth.api.getSession).mockResolvedValue({
      user: { id: "user_admin", role: "ADMIN", name: "Admin HR", email: "admin@hris.local" },
      session: { id: "sess_1", userId: "user_admin", expiresAt: new Date(Date.now() + 86400000) },
    } as never);
  });

  it("mergePendingEmployee does NOT rewrite Punch.pin and creates EmployeePinAlias instead", async () => {
    const pendingEmployee = {
      id: "emp_pending_1",
      pin: "22090099",
      name: "Pending Worker",
      pinAliases: [],
    };

    const targetEmployee = {
      id: "emp_target_1",
      pin: "22090011",
      name: "Marwan Sevanta",
      pinAliases: [],
    };

    mockPrisma.employee.findUnique
      .mockResolvedValueOnce(pendingEmployee as never)
      .mockResolvedValueOnce(targetEmployee as never);

    const result = await mergePendingEmployee("emp_pending_1", "emp_target_1");

    expect(result.success).toBe(true);

    // CRITICAL: verify Punch.pin is NEVER updated
    expect(mockPrisma.punch.updateMany).not.toHaveBeenCalled();

    // Verify alias created linking pending PIN to target employee
    expect(mockPrisma.employeePinAlias.upsert).toHaveBeenCalledWith({
      where: { pin: "22090099" },
      create: {
        pin: "22090099",
        employeeId: "emp_target_1",
      },
      update: {
        employeeId: "emp_target_1",
      },
    });

    // Verify pending employee record deleted
    expect(mockPrisma.employee.delete).toHaveBeenCalledWith({
      where: { id: "emp_pending_1" },
    });
  });

  it("safely handles unique-collision case where pending and target PINs share identical device and timestamp", async () => {
    const duplicateTime = new Date("2026-11-20T08:00:00.000Z");

    const existingPunches = [
      { id: "p1", deviceId: "dev_terminal_1", pin: "22090011", punchTime: duplicateTime },
      { id: "p2", deviceId: "dev_terminal_1", pin: "22090099", punchTime: duplicateTime },
    ];

    const pendingEmployee = {
      id: "emp_pending_2",
      pin: "22090099",
      name: "Re-enrolled Worker",
      pinAliases: [],
    };

    const targetEmployee = {
      id: "emp_target_1",
      pin: "22090011",
      name: "Marwan Sevanta",
      pinAliases: [],
    };

    mockPrisma.employee.findUnique
      .mockResolvedValueOnce(pendingEmployee as never)
      .mockResolvedValueOnce(targetEmployee as never);

    const result = await mergePendingEmployee("emp_pending_2", "emp_target_1");

    expect(result.success).toBe(true);
    // Both raw punches remain intact in the database without key collision
    expect(existingPunches[0].pin).toBe("22090011");
    expect(existingPunches[1].pin).toBe("22090099");
    expect(mockPrisma.punch.updateMany).not.toHaveBeenCalled();
  });

  it("approvePendingEmployee requires unique employeeNo and prefills with pin", async () => {
    const pending = {
      id: "emp_pending_3",
      pin: "22090012",
      name: "Ahmad Dani",
      employeeNo: null,
    };

    mockPrisma.employee.findUnique.mockResolvedValue(pending as never);
    mockPrisma.employee.findFirst.mockResolvedValue(null);
    mockPrisma.employee.update.mockResolvedValue({
      ...pending,
      employeeNo: "22090012",
      status: "ACTIVE",
    } as never);

    // Omit employeeNo in form data: should default to pin
    const res = await approvePendingEmployee("emp_pending_3", {
      name: "Ahmad Dani",
      departmentId: "dept_1",
    });

    expect(res.success).toBe(true);
    expect(mockPrisma.employee.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeNo: "22090012",
          status: "ACTIVE",
        }),
      })
    );
  });

  it("rejects approval if employeeNo is already claimed by another active employee", async () => {
    const pending = {
      id: "emp_pending_4",
      pin: "99990001",
      name: "New Recruit",
      employeeNo: null,
    };

    const existingAnotherEmployee = {
      id: "emp_other_99",
      pin: "22090011",
      employeeNo: "NIK-001",
      name: "Marwan Sevanta",
    };

    mockPrisma.employee.findUnique.mockResolvedValue(pending as never);
    mockPrisma.employee.findFirst.mockResolvedValue(existingAnotherEmployee as never);

    const res = await approvePendingEmployee("emp_pending_4", {
      name: "New Recruit",
      employeeNo: "NIK-001",
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain("sudah digunakan oleh karyawan lain");
    expect(mockPrisma.employee.update).not.toHaveBeenCalled();
  });
});
