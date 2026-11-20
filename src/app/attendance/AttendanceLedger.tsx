"use client";

// Attendance Records Ledger Component
// Tabular employee-day records, raw punches inspection modal, and audited manual adjustment.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import Link from "next/link";
import { id } from "@/lib/i18n/id";
import {
  AttendanceRecordsResult,
  AttendanceRecordItem,
  RawPunchItem,
  getAttendanceRecordsData,
  getRawPunchesForDay,
  createManualAdjustment,
} from "./actions";

interface AttendanceLedgerProps {
  initialData: AttendanceRecordsResult;
}

export function AttendanceLedger({ initialData }: AttendanceLedgerProps) {
  const [data, setData] = useState<AttendanceRecordsResult>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.date);
  const [selectedDept, setSelectedDept] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  // Raw Punches Modal State
  const [rawPunchesModal, setRawPunchesModal] = useState<{
    isOpen: boolean;
    pin: string;
    employeeName: string;
    punches: RawPunchItem[];
    loading: boolean;
  }>({
    isOpen: false,
    pin: "",
    employeeName: "",
    punches: [],
    loading: false,
  });

  // Manual Adjustment Modal State
  const [adjustmentModal, setAdjustmentModal] = useState<{
    isOpen: boolean;
    record: AttendanceRecordItem | null;
    field: "firstIn" | "lastOut" | "status";
    newValue: string;
    reason: string;
    error: string | null;
    saving: boolean;
  }>({
    isOpen: false,
    record: null,
    field: "status",
    newValue: "PRESENT",
    reason: "",
    error: null,
    saving: false,
  });

  const handleFilterChange = (params: {
    date?: string;
    departmentId?: string;
    status?: string;
    search?: string;
    page?: number;
  }) => {
    const nextDate = params.date !== undefined ? params.date : selectedDate;
    const nextDept = params.departmentId !== undefined ? params.departmentId : selectedDept;
    const nextStatus = params.status !== undefined ? params.status : selectedStatus;
    const nextSearch = params.search !== undefined ? params.search : search;
    const nextPage = params.page !== undefined ? params.page : 1;

    setSelectedDate(nextDate);
    setSelectedDept(nextDept);
    setSelectedStatus(nextStatus);
    setSearch(nextSearch);

    startTransition(async () => {
      const refreshed = await getAttendanceRecordsData({
        date: nextDate,
        departmentId: nextDept,
        status: nextStatus,
        search: nextSearch,
        page: nextPage,
        pageSize: data.pageSize,
      });
      setData(refreshed);
    });
  };

  // Open Raw Punches Modal
  const openRawPunches = async (record: AttendanceRecordItem) => {
    setRawPunchesModal({
      isOpen: true,
      pin: record.pin,
      employeeName: record.employeeName,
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

  // Open Manual Adjustment Modal
  const openAdjustment = (record: AttendanceRecordItem) => {
    setAdjustmentModal({
      isOpen: true,
      record,
      field: "status",
      newValue: record.status,
      reason: "",
      error: null,
      saving: false,
    });
  };

  // Submit Adjustment
  const submitAdjustment = async () => {
    if (!adjustmentModal.record) return;

    if (adjustmentModal.reason.trim().length < 5) {
      setAdjustmentModal((prev) => ({
        ...prev,
        error: id.attendanceRecords.reasonRequired,
      }));
      return;
    }

    setAdjustmentModal((prev) => ({ ...prev, saving: true, error: null }));

    const res = await createManualAdjustment({
      attendanceDayId: adjustmentModal.record.id,
      employeeId: adjustmentModal.record.employeeId,
      dateStr: adjustmentModal.record.dateStr,
      field: adjustmentModal.field,
      newValue: adjustmentModal.newValue,
      reason: adjustmentModal.reason,
    });

    if (res.success) {
      setAdjustmentModal((prev) => ({ ...prev, isOpen: false, saving: false }));
      // Refresh current records
      handleFilterChange({});
    } else {
      setAdjustmentModal((prev) => ({
        ...prev,
        saving: false,
        error: res.error || "Gagal menyimpan penyesuaian.",
      }));
    }
  };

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
            Cuti Khusus
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  const formatWorkedTime = (minutes: number) => {
    if (minutes <= 0) return "0:00";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}:${String(m).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.attendanceRecords.pageTitle}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            {id.attendanceRecords.pageSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/reports"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
          >
            {id.actions.export}
          </Link>
        </div>
      </div>

      {/* Filter and Date Selector Toolbar */}
      <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Date Picker */}
          <div>
            <label
              htmlFor="att-date-picker"
              className="block text-xs font-semibold text-[var(--foreground)] mb-1"
            >
              {id.attendanceRecords.date}:
            </label>
            <input
              id="att-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => handleFilterChange({ date: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs font-mono rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>

          {/* Department Filter */}
          <div>
            <label
              htmlFor="att-dept-filter"
              className="block text-xs font-semibold text-[var(--foreground)] mb-1"
            >
              {id.attendance.departemen}:
            </label>
            <select
              id="att-dept-filter"
              value={selectedDept}
              onChange={(e) => handleFilterChange({ departmentId: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            >
              <option value="ALL">{id.employees.allDepartments}</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label
              htmlFor="att-status-filter"
              className="block text-xs font-semibold text-[var(--foreground)] mb-1"
            >
              {id.attendanceRecords.filterStatus}:
            </label>
            <select
              id="att-status-filter"
              value={selectedStatus}
              onChange={(e) => handleFilterChange({ status: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            >
              <option value="ALL">{id.attendanceRecords.allStatuses}</option>
              <option value="PRESENT">Tepat Waktu (PRESENT)</option>
              <option value="LATE">Terlambat (LATE)</option>
              <option value="EARLY_LEAVE">Pulang Awal (EARLY_LEAVE)</option>
              <option value="INCOMPLETE">1 Tap (INCOMPLETE)</option>
              <option value="ABSENT">Absen (ABSENT)</option>
            </select>
          </div>

          {/* Search Box */}
          <div>
            <label
              htmlFor="att-search"
              className="block text-xs font-semibold text-[var(--foreground)] mb-1"
            >
              Cari Pegawai:
            </label>
            <input
              id="att-search"
              type="text"
              placeholder={id.employees.searchPlaceholder}
              value={search}
              onChange={(e) => handleFilterChange({ search: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] placeholder-[var(--muted)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>
        </div>

        {/* Quick Date Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-xs text-[var(--muted)]">
          <div className="flex items-center gap-1.5">
            <span>Preset Tanggal:</span>
            <button
              type="button"
              onClick={() => handleFilterChange({ date: "2026-09-01", page: 1 })}
              className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--border)] text-[var(--foreground)] transition-colors focus-visible:outline-2"
            >
              Sampel (01/09/2026)
            </button>
            <button
              type="button"
              onClick={() => {
                const today = new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Asia/Jakarta",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date());
                handleFilterChange({ date: today, page: 1 });
              }}
              className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--border)] text-[var(--foreground)] transition-colors focus-visible:outline-2"
            >
              Hari Ini
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span>
              Total: <strong className="text-[var(--foreground)] font-semibold">{data.total}</strong> rekaman
            </span>
            {isPending && <span className="text-[var(--brand)] font-medium">Memuat data...</span>}
          </div>
        </div>
      </div>

      {/* Attendance Records Table */}
      <section
        aria-label="Tabel Data Kehadiran"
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
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-[var(--foreground)] mt-3">
              {id.states.empty}
            </h3>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
              Tidak ada data kehadiran untuk tanggal {data.date} dengan kriteria filter yang dipilih.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-3 py-3">
                    PIN
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Nama Pegawai
                  </th>
                  <th scope="col" className="px-3 py-3 font-mono">
                    {id.attendanceRecords.firstIn}
                  </th>
                  <th scope="col" className="px-3 py-3 font-mono">
                    {id.attendanceRecords.lastOut}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    {id.attendanceRecords.late}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    {id.attendanceRecords.earlyLeave}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-mono">
                    {id.attendanceRecords.workedTime}
                  </th>
                  <th scope="col" className="px-3 py-3 text-center">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-3">
                    {id.attendanceRecords.flags}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[var(--border)]/30 transition-colors">
                    <td className="px-3 py-2.5 font-mono font-medium text-[var(--foreground)]">
                      {rec.pin}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-[var(--foreground)]">
                      <Link
                        href={`/employees/${rec.employeeId}`}
                        className="hover:underline focus-visible:outline-2"
                      >
                        {rec.employeeName}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--foreground)]">
                      {rec.firstIn || "-"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--foreground)]">
                      {rec.lastOut || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                      {rec.lateMin > 0 ? `${rec.lateMin} mnt` : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                      {rec.earlyLeaveMin > 0 ? `${rec.earlyLeaveMin} mnt` : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--foreground)]">
                      {formatWorkedTime(rec.workedMin)}
                    </td>
                    <td className="px-3 py-2.5 text-center">{getStatusBadge(rec.status)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {rec.flags.includes("MANUAL_ADJUSTED") && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                            Disesuaikan
                          </span>
                        )}
                        {rec.flags.includes("INCOMPLETE_NO_OUT") && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                            Kurang Keluar
                          </span>
                        )}
                        {rec.flags.includes("INCOMPLETE_NO_IN") && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                            Kurang Masuk
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRawPunches(rec)}
                          className="min-h-[32px] px-2 py-1 text-[11px] font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                          title="Lihat semua ketukan mentah dari terminal"
                        >
                          {id.attendanceRecords.rawPunches}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAdjustment(rec)}
                          className="min-h-[32px] px-2 py-1 text-[11px] font-semibold rounded border border-[var(--brand)] text-[var(--brand)] hover:bg-[var(--brand)] hover:text-white transition-colors focus-visible:outline-2"
                          title="Sesuaikan data jam atau status dengan audit log"
                        >
                          {id.attendanceRecords.adjust}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {data.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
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

      {/* Raw Punches Inspector Modal */}
      {rawPunchesModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="raw-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-lg border border-[var(--border)] bg-[var(--card-bg)] shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div>
                <h3 id="raw-modal-title" className="text-sm font-bold text-[var(--foreground)]">
                  {id.attendanceRecords.rawPunchesTitle}
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Pegawai: <strong>{rawPunchesModal.employeeName}</strong> (PIN: {rawPunchesModal.pin})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRawPunchesModal((prev) => ({ ...prev, isOpen: false }))}
                aria-label="Tutup jendela"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)] focus-visible:outline-2"
              >
                ✕
              </button>
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {rawPunchesModal.loading ? (
                <div className="py-8 text-center text-xs text-[var(--brand)]">
                  Memuat data ketukan...
                </div>
              ) : rawPunchesModal.punches.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--muted)]">
                  {id.attendanceRecords.emptyRawPunches}
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--muted)] font-medium">
                      <th scope="col" className="px-3 py-2 font-mono">
                        {id.attendanceRecords.punchTime}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {id.attendanceRecords.terminal}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {id.attendanceRecords.verifyMethod}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {rawPunchesModal.punches.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-[var(--foreground)]">
                          {p.punchTimeFormatted}
                        </td>
                        <td className="px-3 py-2 text-[var(--foreground)]">
                          {p.deviceName} ({p.deviceSn})
                        </td>
                        <td className="px-3 py-2 text-[var(--muted)]">{p.verifyMethod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--background)] flex justify-end">
              <button
                type="button"
                onClick={() => setRawPunchesModal((prev) => ({ ...prev, isOpen: false }))}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Adjustment Modal */}
      {adjustmentModal.isOpen && adjustmentModal.record && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adj-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--card-bg)] shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div>
                <h3 id="adj-modal-title" className="text-sm font-bold text-[var(--foreground)]">
                  {id.attendanceRecords.adjustmentTitle}
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {adjustmentModal.record.employeeName} ({adjustmentModal.record.pin}) -{" "}
                  {adjustmentModal.record.dateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustmentModal((prev) => ({ ...prev, isOpen: false }))}
                aria-label="Tutup jendela penyesuaian"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)] focus-visible:outline-2"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {adjustmentModal.error && (
                <div
                  className="p-3 rounded border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200"
                  role="alert"
                >
                  {adjustmentModal.error}
                </div>
              )}

              {/* Field to Adjust */}
              <div>
                <label
                  htmlFor="adj-field"
                  className="block font-semibold text-[var(--foreground)] mb-1"
                >
                  {id.attendanceRecords.fieldToAdjust}:
                </label>
                <select
                  id="adj-field"
                  value={adjustmentModal.field}
                  onChange={(e) => {
                    const f = e.target.value as "firstIn" | "lastOut" | "status";
                    let defVal = "PRESENT";
                    if (f === "firstIn") defVal = adjustmentModal.record?.firstIn || "09:00";
                    if (f === "lastOut") defVal = adjustmentModal.record?.lastOut || "18:00";
                    setAdjustmentModal((prev) => ({
                      ...prev,
                      field: f,
                      newValue: defVal,
                    }));
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
                >
                  <option value="status">{id.attendanceRecords.fieldStatus}</option>
                  <option value="firstIn">{id.attendanceRecords.fieldFirstIn}</option>
                  <option value="lastOut">{id.attendanceRecords.fieldLastOut}</option>
                </select>
              </div>

              {/* New Value */}
              <div>
                <label
                  htmlFor="adj-new-value"
                  className="block font-semibold text-[var(--foreground)] mb-1"
                >
                  {id.attendanceRecords.newValue}:
                </label>
                {adjustmentModal.field === "status" ? (
                  <select
                    id="adj-new-value"
                    value={adjustmentModal.newValue}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({ ...prev, newValue: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
                  >
                    <option value="PRESENT">Tepat Waktu (PRESENT)</option>
                    <option value="LATE">Terlambat (LATE)</option>
                    <option value="EARLY_LEAVE">Pulang Awal (EARLY_LEAVE)</option>
                    <option value="ABSENT">Absen (ABSENT)</option>
                    <option value="HOLIDAY">Libur (HOLIDAY)</option>
                    <option value="LEAVE">Cuti Khusus (LEAVE)</option>
                  </select>
                ) : (
                  <input
                    id="adj-new-value"
                    type="time"
                    value={adjustmentModal.newValue}
                    onChange={(e) =>
                      setAdjustmentModal((prev) => ({ ...prev, newValue: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-xs font-mono rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
                  />
                )}
              </div>

              {/* Mandatory Reason */}
              <div>
                <label
                  htmlFor="adj-reason"
                  className="block font-semibold text-[var(--foreground)] mb-1"
                >
                  {id.attendanceRecords.reason}:
                </label>
                <textarea
                  id="adj-reason"
                  rows={3}
                  required
                  placeholder={id.attendanceRecords.reasonPlaceholder}
                  value={adjustmentModal.reason}
                  onChange={(e) =>
                    setAdjustmentModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  className="w-full p-2.5 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] placeholder-[var(--muted)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
                />
                <span className="text-[11px] text-[var(--muted)]">
                  Wajib dicatat untuk memenuhi audit trail HR per R-26 / R-31.
                </span>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--background)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustmentModal((prev) => ({ ...prev, isOpen: false }))}
                disabled={adjustmentModal.saving}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              >
                {id.actions.cancel}
              </button>
              <button
                type="button"
                onClick={submitAdjustment}
                disabled={adjustmentModal.saving}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 disabled:opacity-50 transition-opacity focus-visible:outline-2"
              >
                {adjustmentModal.saving ? "Menyimpan..." : id.attendanceRecords.saveAdjustment}
              </button>
            </div>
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
          <div className="h-6 w-44 bg-[var(--border)] rounded" />
          <div className="h-4 w-72 bg-[var(--border)] rounded mt-1.5" />
        </div>
        <div className="h-10 w-28 bg-[var(--border)] rounded" />
      </div>

      <div className="h-28 bg-[var(--border)] rounded-md" />
      <div className="h-96 bg-[var(--border)] rounded-md" />
    </div>
  );
}
