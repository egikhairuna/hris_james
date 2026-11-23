"use client";

// Attendance Records Ledger Component with Date Range, Preset Buttons,
// Raw Punches Inspector Modal, Accessible Manual Adjustment Modal (with Reason Categories & Recomputation),
// and Audit Penyesuaian Trail Tab.
// Governing Rule: R-02 (no em dashes)

import { useState, useRef, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import {
  AttendanceRecordsResult,
  AttendanceRecordItem,
  RawPunchItem,
  getAttendanceRecordsData,
  getRawPunchesForDay,
  createManualAdjustment,
} from "./actions";
import { AttendanceStatus } from "@prisma/client";
import { EmployeeAvatar } from "@/components/EmployeeAvatar";

interface AttendanceLedgerProps {
  initialData: AttendanceRecordsResult;
}

const REASON_CATEGORIES = [
  "Koreksi Lupa Tap",
  "Tugas Luar Kantor",
  "Kesalahan Mesin",
  "Izin Khusus",
  "Lainnya",
];

export function AttendanceLedger({ initialData }: AttendanceLedgerProps) {
  const [data, setData] = useState<AttendanceRecordsResult>(initialData);
  const [activeTab, setActiveTab] = useState<"records" | "audit">("records");

  const [fromDate, setFromDate] = useState<string>(initialData.from);
  const [toDate, setToDate] = useState<string>(initialData.to);
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");

  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // Raw Punches Modal State
  const [rawPunchesModal, setRawPunchesModal] = useState<{
    isOpen: boolean;
    record: AttendanceRecordItem | null;
    punches: RawPunchItem[];
    loading: boolean;
  }>({
    isOpen: false,
    record: null,
    punches: [],
    loading: false,
  });

  // Manual Adjustment Modal State
  const [adjustmentModal, setAdjustmentModal] = useState<{
    isOpen: boolean;
    record: AttendanceRecordItem | null;
    firstIn: string;
    lastOut: string;
    status: AttendanceStatus;
    shiftId: string;
    category: string;
    reason: string;
    error: string | null;
    saving: boolean;
  }>({
    isOpen: false,
    record: null,
    firstIn: "",
    lastOut: "",
    status: "PRESENT",
    shiftId: "",
    category: "Koreksi Lupa Tap",
    reason: "",
    error: null,
    saving: false,
  });

  const rawModalRef = useRef<HTMLDivElement>(null);
  const rawTriggerRef = useRef<HTMLElement | null>(null);

  const adjModalRef = useRef<HTMLDivElement>(null);
  const adjTriggerRef = useRef<HTMLElement | null>(null);

  const syncUrl = (params?: {
    from?: string;
    to?: string;
    q?: string;
    dept?: string;
    status?: string;
    page?: number;
  }) => {
    const fromVal = params?.from !== undefined ? params.from : fromDate;
    const toVal = params?.to !== undefined ? params.to : toDate;
    const qVal = params?.q !== undefined ? params.q : search;
    const deptVal = params?.dept !== undefined ? params.dept : selectedDept;
    const statusVal = params?.status !== undefined ? params.status : selectedStatus;
    const pageVal = params?.page !== undefined ? params.page : data.page;

    const urlParams = new URLSearchParams();
    if (fromVal) urlParams.set("from", fromVal);
    if (toVal) urlParams.set("to", toVal);
    if (qVal && qVal.trim()) urlParams.set("q", qVal.trim());
    if (deptVal && deptVal !== "ALL") urlParams.set("dept", deptVal);
    if (statusVal && statusVal !== "ALL") urlParams.set("status", statusVal);
    if (pageVal && pageVal > 1) urlParams.set("page", pageVal.toString());

    const qs = urlParams.toString();
    router.replace(`/attendance${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  const handleFilterChange = (params: {
    from?: string;
    to?: string;
    departmentId?: string;
    status?: string;
    search?: string;
    page?: number;
  }) => {
    const nextFrom = params.from !== undefined ? params.from : fromDate;
    const nextTo = params.to !== undefined ? params.to : toDate;
    const nextDept = params.departmentId !== undefined ? params.departmentId : selectedDept;
    const nextStatus = params.status !== undefined ? params.status : selectedStatus;
    const nextSearch = params.search !== undefined ? params.search : search;
    const nextPage = params.page !== undefined ? params.page : 1;

    setFromDate(nextFrom);
    setToDate(nextTo);
    setSelectedDept(nextDept);
    setSelectedStatus(nextStatus);
    setSearch(nextSearch);

    syncUrl({
      from: nextFrom,
      to: nextTo,
      q: nextSearch,
      dept: nextDept,
      status: nextStatus,
      page: nextPage,
    });

    startTransition(async () => {
      const refreshed = await getAttendanceRecordsData({
        from: nextFrom,
        to: nextTo,
        departmentId: nextDept,
        status: nextStatus,
        search: nextSearch,
        page: nextPage,
        pageSize: data.pageSize,
      });
      setData(refreshed);
    });
  };

  // Date Preset Helpers
  const applyPreset = (preset: "thisMonth" | "lastMonth" | "sampleSep2026" | "last7Days") => {
    const timezone = "Asia/Jakarta";
    const now = new Date();
    const todayWib = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);

    let nextFrom = todayWib;
    let nextTo = todayWib;

    if (preset === "thisMonth") {
      nextFrom = `${todayWib.slice(0, 7)}-01`;
      nextTo = todayWib;
    } else if (preset === "lastMonth") {
      const curYear = parseInt(todayWib.slice(0, 4), 10);
      const curMonth = parseInt(todayWib.slice(5, 7), 10);
      const lastMonthDate = new Date(Date.UTC(curYear, curMonth - 2, 1));
      const lmYear = lastMonthDate.getUTCFullYear();
      const lmMonth = lastMonthDate.getUTCMonth() + 1;
      const daysInLm = new Date(Date.UTC(lmYear, lmMonth, 0)).getUTCDate();

      nextFrom = `${lmYear}-${String(lmMonth).padStart(2, "0")}-01`;
      nextTo = `${lmYear}-${String(lmMonth).padStart(2, "0")}-${String(daysInLm).padStart(2, "0")}`;
    } else if (preset === "sampleSep2026") {
      nextFrom = "2026-09-01";
      nextTo = "2026-09-30";
    } else if (preset === "last7Days") {
      const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      nextFrom = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(sevenDaysAgo);
      nextTo = todayWib;
    }

    handleFilterChange({ from: nextFrom, to: nextTo, page: 1 });
  };

  // Open Raw Punches Modal
  const openRawPunches = async (record: AttendanceRecordItem) => {
    rawTriggerRef.current = document.activeElement as HTMLElement;
    setRawPunchesModal({
      isOpen: true,
      record,
      punches: [],
      loading: true,
    });

    const res = await getRawPunchesForDay(record.pin, record.dateStr);
    setRawPunchesModal((prev) => ({
      ...prev,
      punches: res.punches,
      loading: false,
    }));
  };

  const closeRawPunches = () => {
    setRawPunchesModal((prev) => ({ ...prev, isOpen: false }));
    rawTriggerRef.current?.focus();
  };

  // Open Manual Adjustment Modal
  const openAdjustment = (record: AttendanceRecordItem) => {
    adjTriggerRef.current = document.activeElement as HTMLElement;
    const defaultShiftId = data.shifts[0]?.id || "";

    setAdjustmentModal({
      isOpen: true,
      record,
      firstIn: record.firstIn || "",
      lastOut: record.lastOut || "",
      status: record.status,
      shiftId: defaultShiftId,
      category: "Koreksi Lupa Tap",
      reason: "",
      error: null,
      saving: false,
    });
  };

  const closeAdjustment = () => {
    setAdjustmentModal((prev) => ({ ...prev, isOpen: false }));
    adjTriggerRef.current?.focus();
  };

  // Submit Adjustment
  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentModal.record) return;

    if (adjustmentModal.reason.trim().length < 10) {
      setAdjustmentModal((prev) => ({
        ...prev,
        error: "Alasan penyesuaian wajib diisi minimal 10 karakter untuk catatan audit.",
      }));
      return;
    }

    setAdjustmentModal((prev) => ({ ...prev, saving: true, error: null }));

    const res = await createManualAdjustment({
      attendanceDayId: adjustmentModal.record.id,
      employeeId: adjustmentModal.record.employeeId,
      dateStr: adjustmentModal.record.dateStr,
      firstIn: adjustmentModal.firstIn || null,
      lastOut: adjustmentModal.lastOut || null,
      statusOverride: adjustmentModal.status,
      shiftId: adjustmentModal.shiftId || null,
      category: adjustmentModal.category,
      reason: adjustmentModal.reason.trim(),
    });

    if (!res.success) {
      setAdjustmentModal((prev) => ({
        ...prev,
        saving: false,
        error: res.error || "Gagal menerapkan penyesuaian.",
      }));
      return;
    }

    closeAdjustment();

    // Refresh ledger data
    startTransition(async () => {
      const refreshed = await getAttendanceRecordsData({
        from: fromDate,
        to: toDate,
        departmentId: selectedDept,
        status: selectedStatus,
        search,
        page: data.page,
        pageSize: data.pageSize,
      });
      setData(refreshed);
    });
  };

  // Focus trap & Escape listener for Raw Punches Modal
  useEffect(() => {
    if (!rawPunchesModal.isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRawPunches();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [rawPunchesModal.isOpen]);

  // Focus trap & Escape listener for Adjustment Modal
  useEffect(() => {
    if (!adjustmentModal.isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAdjustment();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [adjustmentModal.isOpen]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "PRESENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Tepat Waktu
          </span>
        );
      case "LATE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Terlambat
          </span>
        );
      case "EARLY_LEAVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Pulang Awal
          </span>
        );
      case "LATE_AND_EARLY":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Terlambat & Pulang Awal
          </span>
        );
      case "ABSENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            Absen
          </span>
        );
      case "INCOMPLETE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            1 Tap (Perlu Review)
          </span>
        );
      case "HOLIDAY":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
            Libur
          </span>
        );
      case "LEAVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            Cuti / Izin
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  const isViewer = data.userRole === "VIEWER";
  const isSingleDay = fromDate === toDate;

  return (
    <div className="space-y-6">
      {/* Print-Only Professional Header */}
      <div className="print-only mb-6 pb-4 border-b border-slate-300">
        <h1 className="text-xl font-bold text-black tracking-tight">
          Catatan Kehadiran Karyawan
        </h1>
        <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-4">
          <span><strong>Periode:</strong> {fromDate} s.d. {toDate}</span>
          <span><strong>Total Data:</strong> {data.total} baris</span>
          <span><strong>Dicetak pada:</strong> {new Date().toLocaleDateString("id-ID")}</span>
        </div>
      </div>

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)] no-print">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.attendanceRecords.pageTitle}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            {isSingleDay
              ? `Rekaman kehadiran harian tanggal ${fromDate}.`
              : `Rekaman kehadiran periode ${fromDate} s.d. ${toDate}.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[36px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium text-xs flex items-center gap-1.5 transition-colors focus-visible:outline-2"
          >
            <svg className="w-4 h-4 text-[var(--muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>Cetak / Simpan PDF</span>
          </button>

          {/* Tab Toggle: Rekaman Presensi | Audit Penyesuaian */}
          <div
            role="tablist"
            aria-label="Mode Tampilan Presensi"
            className="flex items-center rounded-md border border-[var(--border)] p-0.5 bg-[var(--card-bg)]"
          >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "records"}
            onClick={() => setActiveTab("records")}
            className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded transition-colors focus-visible:outline-2 ${
              activeTab === "records"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Catatan Kehadiran
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audit"}
            onClick={() => setActiveTab("audit")}
            className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors focus-visible:outline-2 ${
              activeTab === "audit"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <span>Audit Penyesuaian</span>
            {data.adjustments.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  activeTab === "audit"
                    ? "bg-white/20 text-white"
                    : "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200"
                }`}
              >
                {data.adjustments.length}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>

      {/* Filter and Date Range Toolbar */}
      <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3 text-xs no-print">
        {/* Quick Date Range Preset Buttons */}
        <div className="flex flex-wrap items-center gap-2 pb-1 border-b border-[var(--border)]/60">
          <span className="font-semibold text-[var(--muted)] mr-1">Preset Rentang:</span>
          <button
            type="button"
            onClick={() => applyPreset("thisMonth")}
            className="min-h-[30px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => applyPreset("last7Days")}
            className="min-h-[30px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
          >
            7 Hari Terakhir
          </button>
          <button
            type="button"
            onClick={() => applyPreset("lastMonth")}
            className="min-h-[30px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
          >
            Bulan Lalu
          </button>
          <button
            type="button"
            onClick={() => applyPreset("sampleSep2026")}
            className="min-h-[30px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
          >
            Sep 2026 (Sampel)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Dari Tanggal */}
          <div>
            <label htmlFor="filter-from" className="block font-semibold text-[var(--foreground)] mb-1">
              Dari Tanggal
            </label>
            <input
              id="filter-from"
              type="date"
              value={fromDate}
              onChange={(e) => handleFilterChange({ from: e.target.value, page: 1 })}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:ring-2 focus:ring-[var(--brand)] outline-hidden"
            />
          </div>

          {/* Sampai Tanggal */}
          <div>
            <label htmlFor="filter-to" className="block font-semibold text-[var(--foreground)] mb-1">
              Sampai Tanggal
            </label>
            <input
              id="filter-to"
              type="date"
              value={toDate}
              onChange={(e) => handleFilterChange({ to: e.target.value, page: 1 })}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:ring-2 focus:ring-[var(--brand)] outline-hidden"
            />
          </div>

          {/* Departemen */}
          <div>
            <label htmlFor="filter-dept" className="block font-semibold text-[var(--foreground)] mb-1">
              Departemen
            </label>
            <select
              id="filter-dept"
              value={selectedDept}
              onChange={(e) => handleFilterChange({ departmentId: e.target.value, page: 1 })}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] outline-hidden"
            >
              <option value="ALL">{id.employees.allDepartments}</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="filter-status" className="block font-semibold text-[var(--foreground)] mb-1">
              Status Presensi
            </label>
            <select
              id="filter-status"
              value={selectedStatus}
              onChange={(e) => handleFilterChange({ status: e.target.value, page: 1 })}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] outline-hidden"
            >
              <option value="ALL">Semua Status</option>
              <option value="PRESENT">Tepat Waktu</option>
              <option value="LATE">Terlambat</option>
              <option value="EARLY_LEAVE">Pulang Awal</option>
              <option value="LATE_AND_EARLY">Terlambat & Pulang Awal</option>
              <option value="ABSENT">Absen</option>
              <option value="INCOMPLETE">1 Tap (Perlu Review)</option>
              <option value="HOLIDAY">Libur</option>
              <option value="LEAVE">Cuti / Izin</option>
            </select>
          </div>
        </div>

        {/* Search */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <div className="w-full sm:max-w-md">
            <label htmlFor="filter-search" className="sr-only">
              Cari Nama, NIK, atau PIN
            </label>
            <input
              id="filter-search"
              type="text"
              placeholder="Cari nama, nomor induk, atau PIN..."
              value={search}
              onChange={(e) => handleFilterChange({ search: e.target.value, page: 1 })}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] placeholder-[var(--muted)] focus:ring-2 focus:ring-[var(--brand)] outline-hidden"
            />
          </div>

          <div className="flex items-center gap-3 text-[var(--muted)]">
            <span>
              Total: <strong className="text-[var(--foreground)] font-semibold">{data.total}</strong> rekaman
            </span>
            {isPending && <span className="text-[var(--brand)] font-medium">Memuat data...</span>}
          </div>
        </div>
      </div>

      {/* Main View: Catatan Kehadiran OR Audit Penyesuaian */}
      {activeTab === "records" ? (
        <section
          aria-label="Tabel Catatan Kehadiran"
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          {data.records.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <div
                className="w-12 h-12 rounded-full bg-[var(--border)] text-[var(--muted)] mx-auto flex items-center justify-center"
                aria-hidden="true"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </div>
              <h3 className="text-sm font-semibold text-[var(--foreground)] mt-3">
                {id.attendanceRecords.noData}
              </h3>
              <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
                {id.attendanceRecords.noDataHint}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-3 py-2.5 w-10 text-center">
                      Foto
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Nomor Induk
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Tanggal
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Jadwal / Shift
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Masuk
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Keluar
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-mono">
                      Terlambat
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-mono">
                      Pulang Awal
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-mono">
                      Durasi Real
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-center">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[var(--border)]/30 transition-colors">
                      <td className="px-3 py-2 text-center">
                        <EmployeeAvatar
                          employeeId={rec.employeeId}
                          name={rec.employeeName}
                          photoPath={rec.photoPath}
                          photoUpdatedAt={rec.photoUpdatedAt}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-[var(--foreground)]">
                        {rec.employeeNo || rec.pin}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[var(--foreground)]">
                        <Link
                          href={`/employees/${rec.employeeId}`}
                          className="hover:underline focus-visible:outline-2"
                        >
                          {rec.employeeName}
                        </Link>
                      </td>
                      <td className="px-3 py-2 font-mono text-[var(--muted)]">{rec.dateStr}</td>
                      <td className="px-3 py-2 text-[var(--muted)]">{rec.shiftName}</td>
                      <td className="px-3 py-2 font-mono text-[var(--foreground)]">
                        {rec.firstIn || "-"}
                      </td>
                      <td className="px-3 py-2 font-mono text-[var(--foreground)]">
                        {rec.lastOut || "-"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                        {rec.lateMin > 0 ? `${rec.lateMin} mnt` : "-"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                        {rec.earlyLeaveMin > 0 ? `${rec.earlyLeaveMin} mnt` : "-"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium text-[var(--foreground)]">
                        {rec.realWorkFormatted}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {getStatusBadge(rec.status)}
                          {rec.isManualAdjusted && (
                            <span
                              title={
                                rec.latestAdjustment
                                  ? `Disesuaikan oleh ${rec.latestAdjustment.adjustedByName} pada ${rec.latestAdjustment.createdAt.slice(0, 16).replace("T", " ")}: ${rec.latestAdjustment.reason}`
                                  : "Data kehadiran pernah disesuaikan secara manual."
                              }
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-900 cursor-help"
                            >
                              <span>Disesuaikan</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRawPunches(rec)}
                            className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                          >
                            Detail Ketukan
                          </button>
                          {!isViewer && (
                            <button
                              type="button"
                              onClick={() => openAdjustment(rec)}
                              className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
                            >
                              Sesuaikan
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Controls */}
          {data.totalPages > 1 && (
            <div className="p-4 border-t border-[var(--border)] flex items-center justify-between text-xs no-print">
              <span className="text-[var(--muted)]">
                Halaman <strong className="text-[var(--foreground)]">{data.page}</strong> dari{" "}
                <strong className="text-[var(--foreground)]">{data.totalPages}</strong>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFilterChange({ page: data.page - 1 })}
                  disabled={data.page <= 1 || isPending}
                  className="min-h-[36px] px-3 py-1 rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] disabled:opacity-40 transition-colors focus-visible:outline-2"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => handleFilterChange({ page: data.page + 1 })}
                  disabled={data.page >= data.totalPages || isPending}
                  className="min-h-[36px] px-3 py-1 rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] disabled:opacity-40 transition-colors focus-visible:outline-2"
                >
                  Selanjutnya
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* AUDIT PENYESUAIAN VIEW */
        <section
          aria-label="Tabel Audit Penyesuaian Kehadiran"
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Audit Trail Penyesuaian Manual
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Daftar lengkap perubahan manual dengan kategori alasan dan atribusi pengguna.
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--muted)]">
              {data.adjustments.length} catatan
            </span>
          </div>

          {data.adjustments.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <p className="text-xs text-[var(--muted)]">
                Belum ada penyesuaian manual yang tercatat pada rentang tanggal ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-4 py-3 font-mono">
                      Waktu Audit
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Kategori Alasan
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Alasan Lengkap
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Rincian Perubahan
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Disesuaikan Oleh
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.adjustments.map((adj) => (
                    <tr key={adj.id} className="hover:bg-[var(--border)]/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-[var(--foreground)]">
                        {adj.createdAt.slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                          {adj.category || "Lainnya"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-[var(--foreground)] max-w-sm">
                        {adj.reason}
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)] font-mono text-[11px] max-w-md">
                        <div className="truncate" title={adj.newValue}>
                          {adj.newValue}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[var(--foreground)]">
                        {adj.adjustedByName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Raw Punches Inspector Modal */}
      {rawPunchesModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="raw-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
        >
          <div
            ref={rawModalRef}
            className="w-full max-w-xl p-6 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 my-8 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 id="raw-modal-title" className="text-base font-bold text-[var(--foreground)]">
                  Log Ketukan Mentah (ADMS)
                </h2>
                <p className="text-[var(--muted)] mt-0.5">
                  {rawPunchesModal.record?.employeeName} ({rawPunchesModal.record?.employeeNo || rawPunchesModal.record?.pin}) | {rawPunchesModal.record?.dateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={closeRawPunches}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {rawPunchesModal.loading ? (
              <div className="py-12 text-center text-[var(--brand)] font-medium">
                Memuat rekaman ketukan terminal...
              </div>
            ) : rawPunchesModal.punches.length === 0 ? (
              <div className="py-10 text-center text-[var(--muted)]">
                Tidak ada ketukan mentah tercatat di terminal untuk tanggal ini.
              </div>
            ) : (
              <div className="overflow-x-auto border border-[var(--border)] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-slate-50 dark:bg-slate-900/50 text-[var(--muted)] font-medium">
                      <th scope="col" className="px-3 py-2 font-mono">
                        Waktu (WIB)
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Arah
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Metode Verifikasi
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Terminal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {rawPunchesModal.punches.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--border)]/30">
                        <td className="px-3 py-2 font-mono font-medium text-[var(--foreground)]">
                          {p.punchTimeFormatted}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                              p.direction === "MASUK"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                            }`}
                          >
                            {p.direction}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[var(--foreground)]">{p.verifyMethod}</td>
                        <td className="px-3 py-2 text-[var(--muted)] font-mono">
                          {p.deviceName} ({p.deviceSn})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={closeRawPunches}
                className="min-h-[40px] px-4 py-2 rounded-md bg-[var(--card-bg)] border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Adjustment Modal Dialog */}
      {adjustmentModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adj-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
        >
          <div
            ref={adjModalRef}
            className="w-full max-w-lg p-6 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 my-8 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 id="adj-modal-title" className="text-base font-bold text-[var(--foreground)]">
                  Sesuaikan Presensi Manual
                </h2>
                <p className="text-[var(--muted)] mt-0.5">
                  {adjustmentModal.record?.employeeName} | {adjustmentModal.record?.dateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={closeAdjustment}
                aria-label="Tutup dialog"
                className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {adjustmentModal.error && (
              <div
                role="alert"
                className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 text-xs font-medium"
              >
                {adjustmentModal.error}
              </div>
            )}

            <form onSubmit={submitAdjustment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* First In */}
                <div>
                  <label htmlFor="adj-first-in" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jam Masuk (WIB)
                  </label>
                  <input
                    id="adj-first-in"
                    type="time"
                    value={adjustmentModal.firstIn}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({ ...prev, firstIn: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                  <span className="text-[10px] text-[var(--muted)] mt-0.5 block">
                    Kosongkan jika tidak ada ketukan masuk.
                  </span>
                </div>

                {/* Last Out */}
                <div>
                  <label htmlFor="adj-last-out" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jam Keluar (WIB)
                  </label>
                  <input
                    id="adj-last-out"
                    type="time"
                    value={adjustmentModal.lastOut}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({ ...prev, lastOut: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                  <span className="text-[10px] text-[var(--muted)] mt-0.5 block">
                    Kosongkan jika tidak ada ketukan keluar.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Status Override */}
                <div>
                  <label htmlFor="adj-status" className="block font-semibold text-[var(--foreground)] mb-1">
                    Status Presensi
                  </label>
                  <select
                    id="adj-status"
                    value={adjustmentModal.status}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({
                        ...prev,
                        status: e.target.value as AttendanceStatus,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  >
                    <option value="PRESENT">Tepat Waktu</option>
                    <option value="LATE">Terlambat</option>
                    <option value="EARLY_LEAVE">Pulang Awal</option>
                    <option value="LATE_AND_EARLY">Terlambat & Pulang Awal</option>
                    <option value="ABSENT">Absen</option>
                    <option value="INCOMPLETE">1 Tap (Perlu Review)</option>
                    <option value="HOLIDAY">Libur</option>
                    <option value="LEAVE">Cuti / Izin</option>
                  </select>
                </div>

                {/* Shift Override */}
                <div>
                  <label htmlFor="adj-shift" className="block font-semibold text-[var(--foreground)] mb-1">
                    Pilihan Shift
                  </label>
                  <select
                    id="adj-shift"
                    value={adjustmentModal.shiftId}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({ ...prev, shiftId: e.target.value }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  >
                    {data.shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.startTime} - {s.endTime})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category Dropdown */}
              <div>
                <label htmlFor="adj-category" className="block font-semibold text-[var(--foreground)] mb-1">
                  Kategori Alasan Penyesuaian <span className="text-rose-600">*</span>
                </label>
                <select
                  id="adj-category"
                  value={adjustmentModal.category}
                  onChange={(e) =>
                    setAdjustmentModal((prev) => ({ ...prev, category: e.target.value }))
                  }
                  className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                >
                  {REASON_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reason Input (Min 10 chars) */}
              <div>
                <label htmlFor="adj-reason" className="block font-semibold text-[var(--foreground)] mb-1">
                  Alasan Operasional Lengkap <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="adj-reason"
                  rows={3}
                  required
                  placeholder="Jelaskan alasan perubahan presensi secara rinci (minimal 10 karakter)..."
                  value={adjustmentModal.reason}
                  onChange={(e) =>
                    setAdjustmentModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  className="w-full p-2.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                />
                <span className="text-[10px] text-[var(--muted)] mt-0.5 block">
                  Minimal 10 karakter. Perubahan akan tercatat permanen di audit trail dan memicu penghitungan ulang durasi kerja.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={closeAdjustment}
                  disabled={adjustmentModal.saving}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={adjustmentModal.saving}
                  className="min-h-[44px] px-5 py-2 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 transition-opacity focus-visible:outline-2 disabled:opacity-50"
                >
                  {adjustmentModal.saving ? "Menyimpan..." : "Simpan Penyesuaian"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AttendanceSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="h-6 w-48 bg-[var(--border)] rounded" />
          <div className="h-4 w-72 bg-[var(--border)] rounded mt-1.5" />
        </div>
        <div className="h-10 w-64 bg-[var(--border)] rounded" />
      </div>

      <div className="h-28 bg-[var(--border)] rounded-md" />
      <div className="h-96 bg-[var(--border)] rounded-md" />
    </div>
  );
}
