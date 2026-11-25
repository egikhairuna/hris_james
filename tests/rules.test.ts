import { describe, it, expect } from "vitest";
import { computeAttendanceDay, formatMinutesToDuration } from "@/server/attendance/engine";
import { ShiftConfig } from "@/server/attendance/types";
import { convertDeviceTimeToUtc } from "@/server/adms/date-utils";
import { AttendanceStatus } from "@prisma/client";

const standardShift: ShiftConfig = {
  code: "1",
  name: "Shift 1",
  startTime: "09:00",
  endTime: "18:00",
  workMinutes: 540,
  graceMinutes: 0,
  breakMinutes: 0,
  crossesMidnight: false,
};

describe("Attendance Rules Engine (computeAttendanceDay)", () => {
  it("evaluates Normal On-Time day: 08:55 in, 18:05 out", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-01 08:55:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-01 18:05:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.PRESENT);
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(0);
    expect(res.absentMin).toBe(0);
    expect(res.workedMin).toBe(550); // 9h 10m = 550m
  });

  it("evaluates Late Only day: 09:59 in, 18:05 out gives 59 min late", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-07 09:59:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-07 18:05:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-07",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.LATE);
    expect(res.lateMin).toBe(59);
    expect(res.earlyLeaveMin).toBe(0);
    expect(res.absentMin).toBe(0);
    expect(res.workedMin).toBe(486);
  });

  it("evaluates Early Leave Only day: 08:01 in, 16:25 out gives 95 min early leave", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-01 08:01:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-01 16:25:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.EARLY_LEAVE);
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(95); // 18:00 - 16:25 = 95m
    expect(res.absentMin).toBe(0);
    expect(res.workedMin).toBe(504);
  });

  it("evaluates Both Late and Early Leave on same day: 10:15 in, 17:30 out", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-02 10:15:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-02 17:30:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-02",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.LATE_AND_EARLY);
    expect(res.lateMin).toBe(75); // 10:15 - 09:00 = 75m
    expect(res.earlyLeaveMin).toBe(30); // 18:00 - 17:30 = 30m
    expect(res.absentMin).toBe(0);
    expect(res.workedMin).toBe(435);
  });

  it("evaluates Single Punch Before Midpoint (13:30): 12:02 gives late 182, absent 358", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-30 12:02:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-30",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.INCOMPLETE);
    expect(res.firstIn).not.toBeNull();
    expect(res.lastOut).toBeNull();
    expect(res.lateMin).toBe(182); // 12:02 - 09:00 = 182m
    expect(res.earlyLeaveMin).toBe(0);
    expect(res.absentMin).toBe(358); // 540 - 182 = 358m
    expect(res.workedMin).toBe(0);
    expect(res.flags).toContain("INCOMPLETE_NO_OUT");
  });

  it("evaluates Single Punch After Midpoint (13:30): 20:47 gives late 0, early 0, absent 540", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-16 20:47:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-16",
      punches,
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.INCOMPLETE);
    expect(res.firstIn).toBeNull();
    expect(res.lastOut).not.toBeNull();
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(0); // Left after 18:00
    expect(res.absentMin).toBe(540);
    expect(res.workedMin).toBe(0);
    expect(res.flags).toContain("INCOMPLETE_NO_IN");
  });

  it("evaluates Zero Punches on Scheduled Day: status ABSENT, absentMin 540", () => {
    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-05",
      punches: [],
      shift: standardShift,
      scheduleCode: "1",
    });

    expect(res.status).toBe(AttendanceStatus.ABSENT);
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(0);
    expect(res.absentMin).toBe(540);
    expect(res.workedMin).toBe(0);
  });

  it("evaluates Unscheduled / Libur Day: status HOLIDAY, absentMin 0", () => {
    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-05",
      punches: [],
      shift: standardShift,
      scheduleCode: "LIBUR",
    });

    expect(res.status).toBe(AttendanceStatus.HOLIDAY);
    expect(res.absentMin).toBe(0);
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(0);
  });

  it("evaluates Special Leave Day (25 Cuti): status LEAVE, absentMin 0", () => {
    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-15",
      punches: [],
      shift: standardShift,
      scheduleCode: "25",
    });

    expect(res.status).toBe(AttendanceStatus.LEAVE);
    expect(res.absentMin).toBe(0);
    expect(res.flags).toContain("LEAVE_25");
  });

  it("evaluates Cross-Midnight Shift: 21:00 in, 05:00 out (next day)", () => {
    const nightShift: ShiftConfig = {
      code: "NIGHT",
      name: "Shift Malam",
      startTime: "21:00",
      endTime: "05:00",
      workMinutes: 480,
      crossesMidnight: true,
    };

    const punches = [
      convertDeviceTimeToUtc("2026-09-01 21:00:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-02 05:00:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches,
      shift: nightShift,
      scheduleCode: "NIGHT",
    });

    expect(res.status).toBe(AttendanceStatus.PRESENT);
    expect(res.lateMin).toBe(0);
    expect(res.earlyLeaveMin).toBe(0);
    expect(res.workedMin).toBe(480); // 8 hours = 480 min
  });

  it("applies Manual Adjustment Overlay correctly", () => {
    const punches = [
      convertDeviceTimeToUtc("2026-09-01 10:00:00", "Asia/Jakarta"),
      convertDeviceTimeToUtc("2026-09-01 18:00:00", "Asia/Jakarta"),
    ];

    const res = computeAttendanceDay({
      employeeId: "emp_1",
      dateStr: "2026-09-01",
      punches,
      shift: standardShift,
      scheduleCode: "1",
      adjustments: [
        { field: "lateMin", value: 0, reason: "Disetujui dinas luar" },
        { field: "status", value: AttendanceStatus.PRESENT, reason: "Dinas luar" },
      ],
    });

    expect(res.status).toBe(AttendanceStatus.PRESENT);
    expect(res.lateMin).toBe(0);
    expect(res.flags).toContain("MANUAL_ADJUSTED");
  });

  describe("Flat 8-Hour Operational Rules Engine (08:00 - 21:00)", () => {
    const flatShift: ShiftConfig = {
      code: "1",
      name: "Jam Kerja Fleksibel (8 Jam)",
      startTime: "08:00",
      endTime: "21:00",
      workMinutes: 480,
      graceMinutes: 15,
      isFlatRule: true,
    };

    it("User Case 1: 07:30 in, 15:30 out gives 7h 30m (450m) worked, 0 late, 30m kurang jam", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 07:30:00", "Asia/Jakarta"),
        convertDeviceTimeToUtc("2026-11-25 15:30:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.firstInTimeStr).toBe("07:30");
      expect(res.lastOutTimeStr).toBe("15:30");
      expect(res.workedMin).toBe(450); // 7 hours 30 min (08:00 to 15:30)
      expect(res.lateMin).toBe(0);
      expect(res.earlyLeaveMin).toBe(30); // 480 - 450 = 30 min kurang jam
      expect(res.status).toBe(AttendanceStatus.EARLY_LEAVE);
    });

    it("User Case 2: 14:00 in, 22:00 out gives 7h (420m) worked, 60m late (Opsi A from 13:00), 60m kurang jam", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 14:00:00", "Asia/Jakarta"),
        convertDeviceTimeToUtc("2026-11-25 22:00:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.firstInTimeStr).toBe("14:00");
      expect(res.lastOutTimeStr).toBe("22:00");
      expect(res.workedMin).toBe(420); // 7 hours (14:00 to clamped 21:00)
      expect(res.lateMin).toBe(60); // 14:00 - 13:00 = 60 min late (Opsi A)
      expect(res.earlyLeaveMin).toBe(60); // 480 - 420 = 60 min kurang jam
      expect(res.status).toBe(AttendanceStatus.LATE_AND_EARLY);
    });

    it("Full 8-Hour day: 08:00 in, 16:00 out gives 480m worked, 0 late, 0 kurang jam, PRESENT", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 08:00:00", "Asia/Jakarta"),
        convertDeviceTimeToUtc("2026-11-25 16:00:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.workedMin).toBe(480);
      expect(res.lateMin).toBe(0);
      expect(res.earlyLeaveMin).toBe(0);
      expect(res.status).toBe(AttendanceStatus.PRESENT);
    });

    it("Tolerance check: 13:10 in (within 13:15 grace) gives 0 late", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 13:10:00", "Asia/Jakarta"),
        convertDeviceTimeToUtc("2026-11-25 21:15:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.lateMin).toBe(0); // <= 13:15 is NOT late
      expect(res.workedMin).toBe(470); // 13:10 to 21:00 = 470 min
      expect(res.earlyLeaveMin).toBe(10); // 480 - 470 = 10 min
      expect(res.status).toBe(AttendanceStatus.EARLY_LEAVE);
    });

    it("Single tap before 14:00: 09:00 in gives INCOMPLETE_NO_OUT", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 09:00:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.status).toBe(AttendanceStatus.INCOMPLETE);
      expect(res.flags).toContain("INCOMPLETE_NO_OUT");
      expect(res.lateMin).toBe(0);
      expect(res.firstIn).not.toBeNull();
      expect(res.lastOut).toBeNull();
    });

    it("Single tap after 14:00: 17:30 out gives INCOMPLETE_NO_IN", () => {
      const punches = [
        convertDeviceTimeToUtc("2026-11-25 17:30:00", "Asia/Jakarta"),
      ];

      const res = computeAttendanceDay({
        employeeId: "emp_1",
        dateStr: "2026-11-25",
        punches,
        shift: flatShift,
        scheduleCode: "1",
      });

      expect(res.status).toBe(AttendanceStatus.INCOMPLETE);
      expect(res.flags).toContain("INCOMPLETE_NO_IN");
      expect(res.firstIn).toBeNull();
      expect(res.lastOut).not.toBeNull();
    });
  });
});
