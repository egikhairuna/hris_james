import { describe, it, expect, vi, beforeEach } from "vitest";
import { AdmsIngestService } from "@/server/adms/ingest";
import { prisma } from "@/lib/db";
import { DeviceStatus, EmployeeStatus } from "@prisma/client";
import { ScheduleService } from "@/server/attendance/schedule";

// Mock ScheduleService
vi.mock("@/server/attendance/schedule", () => ({
  ScheduleService: {
    recomputeEmployeeDays: vi.fn().mockResolvedValue(1),
  },
}));

// Mock prisma client
vi.mock("@/lib/db", () => {
  const p: Record<string, unknown> = {
    device: {
      findUnique: vi.fn(),
    },
    punch: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      createMany: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
    },
    employee: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    ingestError: {
      create: vi.fn(),
    },
    attendanceDay: {
      upsert: vi.fn(),
    },
    department: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    employeePinAlias: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
  };
  p.$transaction = vi.fn(async (cb: (tx: Record<string, unknown>) => Promise<unknown>) => cb(p));
  return { prisma: p };
});

describe("AdmsIngestService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("ingestAttlog", () => {
    it("skips duplicate punches idempotently", async () => {
      vi.mocked(prisma.device.findUnique).mockResolvedValue({
        id: "dev_1",
        sn: "SN_123",
        status: DeviceStatus.ACTIVE,
        timezone: "Asia/Jakarta",
      } as never);

      // Simulate punch already exists in database within 1-minute window
      vi.mocked(prisma.punch.findMany).mockResolvedValue([
        {
          pin: "22090011",
          punchTime: new Date("2026-09-01T02:59:12.000Z"),
          deviceId: "dev_1",
        },
      ] as never);

      const payload = "22090011\t2026-09-01 09:59:12\t0\t1\t0\n";
      const result = await AdmsIngestService.ingestAttlog("SN_123", payload);

      expect(result.insertedPunches).toBe(0);
      expect(result.duplicatePunches).toBe(1);
      expect(prisma.punch.createMany).not.toHaveBeenCalled();
    });

    it("inserts new punch and auto-enrolls unknown PIN to PENDING queue", async () => {
      vi.mocked(prisma.device.findUnique).mockResolvedValue({
        id: "dev_1",
        sn: "SN_123",
        status: DeviceStatus.ACTIVE,
        timezone: "Asia/Jakarta",
      } as never);

      vi.mocked(prisma.punch.findMany).mockResolvedValue([]);
      vi.mocked(prisma.punch.createMany).mockResolvedValue({ count: 1 } as never);

      // Simulate employee does not exist yet
      vi.mocked(prisma.employee.findMany).mockResolvedValue([]);
      vi.mocked(prisma.employeePinAlias.findMany).mockResolvedValue([]);
      vi.mocked(prisma.employee.create).mockResolvedValue({ id: "emp_new", pin: "22090011" } as never);

      const payload = "22090011\t2026-09-01 09:59:12\t0\t1\t0\n";
      const result = await AdmsIngestService.ingestAttlog("SN_123", payload);

      expect(result.insertedPunches).toBe(1);
      expect(result.duplicatePunches).toBe(0);
      expect(prisma.punch.createMany).toHaveBeenCalledTimes(1);

      // Verify auto-enrollment into Employee table with status PENDING
      expect(prisma.employee.create).toHaveBeenCalledWith({
        data: {
          pin: "22090011",
          name: "Karyawan 22090011",
          status: EmployeeStatus.PENDING,
        },
      });
    });

    it("collapses duplicate taps within 1-minute window for identical PIN", async () => {
      vi.mocked(prisma.device.findUnique).mockResolvedValue({
        id: "dev_1",
        sn: "SN_123",
        status: DeviceStatus.ACTIVE,
        timezone: "Asia/Jakarta",
      } as never);

      vi.mocked(prisma.punch.findMany).mockResolvedValue([]);
      vi.mocked(prisma.punch.createMany).mockResolvedValue({ count: 1 } as never);
      vi.mocked(prisma.employee.findMany).mockResolvedValue([{ id: "emp_1", pin: "22090011", status: EmployeeStatus.ACTIVE }] as never);
      vi.mocked(prisma.employeePinAlias.findMany).mockResolvedValue([]);

      // 2 taps by 22090011 within 28 seconds
      const payload =
        "22090011\t2026-09-01 09:59:12\t0\t1\t0\n" +
        "22090011\t2026-09-01 09:59:40\t0\t1\t0\n";

      const result = await AdmsIngestService.ingestAttlog("SN_123", payload);

      expect(result.insertedPunches).toBe(1);
      expect(result.duplicatePunches).toBe(1);
      expect(prisma.punch.createMany).toHaveBeenCalledTimes(1);
    });

    it("detects clock drift when device punch time differs > 5 minutes from receivedAt", async () => {
      vi.mocked(prisma.device.findUnique).mockResolvedValue({
        id: "dev_1",
        sn: "SN_123",
        status: DeviceStatus.ACTIVE,
        timezone: "Asia/Jakarta",
      } as never);

      vi.mocked(prisma.punch.findMany).mockResolvedValue([]);
      vi.mocked(prisma.punch.createMany).mockResolvedValue({ count: 1 } as never);
      vi.mocked(prisma.employee.findMany).mockResolvedValue([{ id: "emp_1", pin: "22090011", status: EmployeeStatus.ACTIVE }] as never);
      vi.mocked(prisma.employeePinAlias.findMany).mockResolvedValue([]);

      // Punch time 08:00 WIB, receivedAt 10:00 WIB (2 hours drift)
      const receivedAt = new Date("2026-09-01T03:00:00.000Z"); // 10:00 WIB
      const payload = "22090011\t2026-09-01 08:00:00\t0\t1\t0\n";

      const result = await AdmsIngestService.ingestAttlog("SN_123", payload, receivedAt);

      expect(result.clockDriftWarning).toBe(true);
    });
  });

  describe("backfillEmployeeAttendance", () => {
    it("groups stored punches by date and recomputes AttendanceDay via ScheduleService", async () => {
      vi.mocked(prisma.employee.findUnique).mockResolvedValue({
        id: "emp_1",
        pin: "22090011",
        pinAliases: [],
      } as never);

      // Simulate 2 punches on 2026-09-01 (09:59 WIB and 18:02 WIB)
      vi.mocked(prisma.punch.findMany).mockResolvedValue([
        {
          id: "p1",
          pin: "22090011",
          punchTime: new Date("2026-09-01T02:59:12.000Z"), // 09:59:12 WIB
        },
        {
          id: "p2",
          pin: "22090011",
          punchTime: new Date("2026-09-01T11:02:45.000Z"), // 18:02:45 WIB
        },
      ] as never);

      const daysCount = await AdmsIngestService.backfillEmployeeAttendance("emp_1", "Asia/Jakarta");

      expect(daysCount).toBe(1);
      expect(ScheduleService.recomputeEmployeeDays).toHaveBeenCalledTimes(1);
      expect(ScheduleService.recomputeEmployeeDays).toHaveBeenCalledWith(
        "emp_1",
        [new Date("2026-09-01T00:00:00.000Z")],
        "Asia/Jakarta"
      );
    });
  });
});
