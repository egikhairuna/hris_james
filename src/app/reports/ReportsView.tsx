"use client";

// Reports and Export View Component
// Export dialog with period selection, sheet inclusion, XLSX/XLS format toggle, and on-screen preview tabs.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import { ReportsPageData, getReportsData } from "./actions";
import { useCurrentUser } from "@/lib/auth-client";

interface ReportsViewProps {
  initialData: ReportsPageData;
}

type TabType = "jadwalInfo" | "statAbsen" | "lapLogAbsen" | "exceptionStat" | "kartuLaporan";

function formatMinutesToDuration(minutes: number): string {
  if (minutes <= 0) return "0:00";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export function ReportsView({ initialData }: ReportsViewProps) {
  const { canExport } = useCurrentUser();
  const [data, setData] = useState<ReportsPageData>(initialData);
  const [startDate, setStartDate] = useState<string>(initialData.dataset.startDate);
  const [endDate, setEndDate] = useState<string>(initialData.dataset.endDate);
  const [departmentId, setDepartmentId] = useState<string>("ALL");
  const [format, setFormat] = useState<"xlsx" | "xls">("xlsx");
  const [activeTab, setActiveTab] = useState<TabType>("lapLogAbsen");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(30);
  const [isPending, startTransition] = useTransition();

  const [sheets, setSheets] = useState({
    jadwalInfo: true,
    statAbsen: true,
    lapLogAbsen: true,
    exceptionStat: true,
    kartuLaporan: true,
  });

  const dataset = data.dataset;
  const totalEmployees = dataset.employees.length;
  const totalPages = Math.max(1, Math.ceil(totalEmployees / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedEmployees = dataset.employees.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleRefreshPreview = (newStart?: string, newEnd?: string, newDept?: string) => {
    const s = newStart || startDate;
    const e = newEnd || endDate;
    const d = newDept || departmentId;

    setStartDate(s);
    setEndDate(e);
    setDepartmentId(d);

    startTransition(async () => {
      const refreshed = await getReportsData({
        startDate: s,
        endDate: e,
        departmentId: d,
      });
      setData(refreshed);
    });
  };

  const handleQuickPreset = (preset: "sample" | "currentMonth") => {
    if (preset === "sample") {
      handleRefreshPreview("2026-09-01", "2026-09-30");
    } else if (preset === "currentMonth") {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const lastDay = new Date(Date.UTC(y, now.getMonth() + 1, 0)).getUTCDate();
      handleRefreshPreview(`${y}-${m}-01`, `${y}-${m}-${String(lastDay).padStart(2, "0")}`);
    }
  };

  const getDownloadUrl = (layoutMode: "horizontal" | "multi" = "horizontal") => {
    const activeSheets = Object.entries(sheets)
      .filter(([_, active]) => active)
      .map(([k]) => k)
      .join(",");

    const params = new URLSearchParams({
      startDate,
      endDate,
      departmentId,
      format: layoutMode === "horizontal" ? "xlsx" : format,
      sheets: activeSheets,
      layout: layoutMode,
    });

    return `/api/reports/export?${params.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Print-Only Professional Header */}
      <div className="print-only mb-6 pb-4 border-b border-slate-300">
        <h1 className="text-xl font-bold text-black tracking-tight">
          Laporan Rekapitulasi Presensi Karyawan
        </h1>
        <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-4">
          <span><strong>Periode:</strong> {dataset.dateRangeStr}</span>
          <span><strong>Departemen:</strong> {departmentId === "ALL" ? "Semua Departemen" : departmentId}</span>
          <span><strong>Total Karyawan:</strong> {totalEmployees}</span>
          <span><strong>Dicetak pada:</strong> {new Date().toLocaleDateString("id-ID")}</span>
        </div>
      </div>

      <div className="pb-4 border-b border-[var(--border)] no-print">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.nav.reports}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Konfigurasi ekspor Excel (XLSX / XLS BIFF8) dan pratinjau data laporan multi-lembar.
        </p>
      </div>

      <section
        aria-label="Dialog Konfigurasi Ekspor"
        className="p-5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold text-[var(--foreground)]">
            Pengaturan Parameter Laporan
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--muted)]">Preset Cepat:</span>
            <button
              type="button"
              onClick={() => handleQuickPreset("sample")}
              className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
            >
              September 2026 (Sampel)
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset("currentMonth")}
              className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium transition-colors focus-visible:outline-2"
            >
              Bulan Ini
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label htmlFor="exp-start" className="block font-semibold text-[var(--foreground)] mb-1">
              Tanggal Awal:
            </label>
            <input
              id="exp-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 font-mono rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exp-end" className="block font-semibold text-[var(--foreground)] mb-1">
              Tanggal Akhir (Maks. 366 hari):
            </label>
            <input
              id="exp-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 font-mono rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exp-dept" className="block font-semibold text-[var(--foreground)] mb-1">
              Departemen:
            </label>
            <select
              id="exp-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            >
              <option value="ALL">Semua Departemen ({data.departments.length})</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[var(--foreground)] mb-1">
              Format Berkas:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormat("xlsx")}
                className={`min-h-[44px] px-2 py-1.5 rounded-md border text-xs font-semibold flex items-center justify-center transition-colors focus-visible:outline-2 ${
                  format === "xlsx"
                    ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                    : "border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)]"
                }`}
              >
                XLSX (Modern)
              </button>
              <button
                type="button"
                onClick={() => setFormat("xls")}
                className={`min-h-[44px] px-2 py-1.5 rounded-md border text-xs font-semibold flex items-center justify-center transition-colors focus-visible:outline-2 ${
                  format === "xls"
                    ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                    : "border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)]"
                }`}
              >
                XLS (BIFF8)
              </button>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <span className="block text-xs font-semibold text-[var(--foreground)] mb-2">
            Lembar yang Disertakan:
          </span>
          <div className="flex flex-wrap gap-4 text-xs text-[var(--foreground)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sheets.jadwalInfo}
                onChange={(e) => setSheets({ ...sheets, jadwalInfo: e.target.checked })}
                className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>1. Jadwal Info</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sheets.statAbsen}
                onChange={(e) => setSheets({ ...sheets, statAbsen: e.target.checked })}
                className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>2. Stat. Absen</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sheets.lapLogAbsen}
                onChange={(e) => setSheets({ ...sheets, lapLogAbsen: e.target.checked })}
                className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>3. Lap. Log Absen</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sheets.exceptionStat}
                onChange={(e) => setSheets({ ...sheets, exceptionStat: e.target.checked })}
                className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>4. Exception Stat.</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sheets.kartuLaporan}
                onChange={(e) => setSheets({ ...sheets, kartuLaporan: e.target.checked })}
                className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>5..N. Kartu Laporan</span>
            </label>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={() => handleRefreshPreview()}
            disabled={isPending}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            {isPending ? "Memperbarui Pratinjau..." : "Perbarui Pratinjau di Bawah"}
          </button>

          {canExport ? (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={getDownloadUrl("horizontal")}
                download
                className="min-h-[44px] px-5 py-2.5 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 inline-flex items-center justify-center gap-2 transition-opacity focus-visible:outline-2"
                title="Ekspor rekapitulasi presensi satu sheet layout horizontal sesuai format standar"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                <span>Unduh Rekap Bulanan (1 Sheet Sesuai Format)</span>
              </a>
              <a
                href={getDownloadUrl("multi")}
                download
                className="min-h-[44px] px-4 py-2.5 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2"
                title="Ekspor laporan lengkap 5 lembar"
              >
                <span>Unduh Multi-Lembar ({format.toUpperCase()})</span>
              </a>
            </div>
          ) : (
            <div className="text-xs text-[var(--muted)] flex items-center gap-1.5 p-2 bg-[var(--card-bg)] border border-[var(--border)] rounded">
              <span>Pengunduhan laporan dibatasi untuk Administrator dan HR.</span>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Pratinjau Lembar Laporan"
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden space-y-4"
      >
        <div className="px-5 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-[var(--foreground)] mr-2">Pratinjau Lembar:</span>
            {[
              { key: "lapLogAbsen", label: "Daily Attendance (Log Absen)" },
              { key: "statAbsen", label: "Statistik Absensi" },
              { key: "jadwalInfo", label: "Jadwal Shift" },
              { key: "exceptionStat", label: "Pengecualian" },
              { key: "kartuLaporan", label: "Kartu Laporan" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key as TabType);
                  setPage(1);
                }}
                className={`min-h-[36px] px-3 py-1 rounded text-xs font-semibold transition-colors focus-visible:outline-2 ${
                  activeTab === tab.key
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[36px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-medium text-xs flex items-center gap-1.5 transition-colors focus-visible:outline-2 no-print"
            >
              <svg className="w-4 h-4 text-[var(--muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>Cetak / Simpan PDF</span>
            </button>
            <span className="text-xs font-mono text-[var(--muted)] no-print">
              {dataset.employees.length} Karyawan | {dataset.daysList.length} Hari
            </span>
          </div>
        </div>

        <div className="p-4 overflow-x-auto text-xs">
          {activeTab === "lapLogAbsen" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between font-semibold text-[var(--foreground)]">
                <span>Lap. Detail Absensi ({dataset.dateRangeStr})</span>
                <span className="text-xs text-[var(--muted)] font-normal no-print">
                  Format tabel sesuai Excel (Waktu Tap Masuk / Keluar)
                </span>
              </div>
              <div className="overflow-x-auto border border-[var(--border)] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)] w-24">ID</th>
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)] min-w-[160px]">Nama</th>
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)] min-w-[120px]">Departemen</th>
                      {dataset.daysList.map((d) => (
                        <th key={d.day} scope="col" className="px-2 py-1 text-center font-mono border-r border-[var(--border)] min-w-[64px]">
                          <div>{d.day}</div>
                        </th>
                      ))}
                    </tr>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      {dataset.daysList.map((d) => (
                        <th key={d.day} scope="col" className="px-2 py-1 text-center font-mono text-[10px] text-[var(--muted)] border-r border-[var(--border)]">
                          {d.dayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {paginatedEmployees.map((emp) => (
                      <tr key={emp.employee.id} className="hover:bg-[var(--border)]/30">
                        <td className="px-3 py-2 font-mono font-medium border-r border-[var(--border)] text-[var(--foreground)]">{emp.employee.pin}</td>
                        <td className="px-3 py-2 font-semibold text-[var(--foreground)] border-r border-[var(--border)] whitespace-nowrap">{emp.employee.name}</td>
                        <td className="px-3 py-2 text-[var(--muted)] border-r border-[var(--border)] whitespace-nowrap">{emp.employee.departmentName}</td>
                        {emp.days.map((d) => {
                          const flags = d.flags || [];
                          if (flags.includes("SAKIT")) {
                            return (
                              <td key={d.day} className="px-2 py-1.5 text-center border-r border-[var(--border)]">
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                                  Sakit
                                </span>
                              </td>
                            );
                          }
                          if (flags.includes("IZIN")) {
                            return (
                              <td key={d.day} className="px-2 py-1.5 text-center border-r border-[var(--border)]">
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                                  Izin
                                </span>
                              </td>
                            );
                          }
                          if (flags.includes("LIBUR")) {
                            return (
                              <td key={d.day} className="px-2 py-1.5 text-center border-r border-[var(--border)]">
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
                                  Libur
                                </span>
                              </td>
                            );
                          }
                          return (
                            <td key={d.day} className="px-2 py-1.5 text-center font-mono text-[11px] border-r border-[var(--border)] whitespace-pre-line leading-tight text-[var(--foreground)]">
                              {d.allPunches.length > 0 ? d.allPunches.join("\n") : "-"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "statAbsen" && (
            <div className="space-y-3">
              <div className="font-semibold text-[var(--foreground)]">Lap. Statistik Absensi ({dataset.dateRangeStr})</div>
              <div className="overflow-x-auto border border-[var(--border)] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      <th scope="col" className="px-3 py-2">ID</th>
                      <th scope="col" className="px-3 py-2">Nama</th>
                      <th scope="col" className="px-3 py-2 font-mono">Normal</th>
                      <th scope="col" className="px-3 py-2 font-mono">Real</th>
                      <th scope="col" className="px-3 py-2 text-center">Terlambat (Kali)</th>
                      <th scope="col" className="px-3 py-2 text-right">Terlambat (Min)</th>
                      <th scope="col" className="px-3 py-2 text-center">Pulang Awal (Kali)</th>
                      <th scope="col" className="px-3 py-2 text-right">Pulang Awal (Min)</th>
                      <th scope="col" className="px-3 py-2 text-center font-mono">Hari Absen</th>
                      <th scope="col" className="px-3 py-2 text-center">Absen (Hari)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {paginatedEmployees.map((emp) => (
                      <tr key={emp.employee.id} className="hover:bg-[var(--border)]/30">
                        <td className="px-3 py-2 font-mono">{emp.employee.pin}</td>
                        <td className="px-3 py-2 font-semibold text-[var(--foreground)]">{emp.employee.name}</td>
                        <td className="px-3 py-2 font-mono text-[var(--muted)]">
                          {formatMinutesToDuration(emp.summary.normalWorkMinutes)}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-[var(--foreground)]">
                          {formatMinutesToDuration(emp.summary.realWorkMinutes)}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.lateCount}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.lateMinutes}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.earlyLeaveCount}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.earlyLeaveMinutes}
                        </td>
                        <td className="px-3 py-2 text-center font-mono font-semibold text-[var(--foreground)]">
                          {emp.summary.scheduledDays}/{emp.summary.presentDays}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-rose-700 dark:text-rose-400">
                          {emp.summary.absentDays}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "jadwalInfo" && (
            <div className="space-y-3">
              <div className="font-semibold text-[var(--foreground)]">Laporan Jadwal ({dataset.dateRangeStr})</div>
              <div className="overflow-x-auto border border-[var(--border)] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)]">ID</th>
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)]">Nama</th>
                      <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)]">Departemen</th>
                      {dataset.daysList.map((d) => (
                        <th key={d.day} scope="col" className="px-1.5 py-1 text-center font-mono border-r border-[var(--border)]">
                          <div>{d.day}</div>
                        </th>
                      ))}
                    </tr>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      {dataset.daysList.map((d) => (
                        <th key={d.day} scope="col" className="px-1.5 py-1 text-center font-mono text-[10px] text-[var(--muted)] border-r border-[var(--border)]">
                          {d.dayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {paginatedEmployees.map((emp) => (
                      <tr key={emp.employee.id} className="hover:bg-[var(--border)]/30">
                        <td className="px-3 py-2 font-mono border-r border-[var(--border)]">{emp.employee.pin}</td>
                        <td className="px-3 py-2 font-semibold text-[var(--foreground)] border-r border-[var(--border)] whitespace-nowrap">{emp.employee.name}</td>
                        <td className="px-3 py-2 text-[var(--muted)] border-r border-[var(--border)] whitespace-nowrap">{emp.employee.departmentName}</td>
                        {emp.days.map((d) => (
                          <td key={d.day} className="px-1.5 py-1 text-center font-mono font-medium border-r border-[var(--border)]">
                            {d.scheduleCode || "-"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "exceptionStat" && (
            <div className="space-y-3">
              <div className="font-semibold text-[var(--foreground)]">Exc. Lap. Statistik ({dataset.dateRangeStr})</div>
              <div className="overflow-x-auto border border-[var(--border)] rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                      <th scope="col" className="px-3 py-2">ID</th>
                      <th scope="col" className="px-3 py-2">Nama</th>
                      <th scope="col" className="px-3 py-2">Tanggal</th>
                      <th scope="col" className="px-3 py-2 font-mono">Masuk</th>
                      <th scope="col" className="px-3 py-2 font-mono">Keluar</th>
                      <th scope="col" className="px-3 py-2 text-right">Terlambat</th>
                      <th scope="col" className="px-3 py-2 text-right">Pulang Awal</th>
                      <th scope="col" className="px-3 py-2 text-right">Absen</th>
                      <th scope="col" className="px-3 py-2 text-right font-bold">Total</th>
                      <th scope="col" className="px-3 py-2">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {paginatedEmployees.flatMap((emp) =>
                      emp.days
                        .filter((d) => d.lateMin > 0 || d.earlyLeaveMin > 0 || (d.status === "ABSENT" && d.scheduleCode !== ""))
                        .map((d) => (
                          <tr key={`${emp.employee.id}_${d.dateStr}`} className="hover:bg-[var(--border)]/30">
                            <td className="px-3 py-1.5 font-mono">{emp.employee.pin}</td>
                            <td className="px-3 py-1.5 font-semibold text-[var(--foreground)] whitespace-nowrap">{emp.employee.name}</td>
                            <td className="px-3 py-1.5 font-mono">{d.dateStr}</td>
                            <td className="px-3 py-1.5 font-mono">{d.firstIn || "-"}</td>
                            <td className="px-3 py-1.5 font-mono">{d.lastOut || "-"}</td>
                            <td className="px-3 py-1.5 text-right font-mono text-amber-700 dark:text-amber-400">
                              {d.lateMin > 0 ? `${d.lateMin} mnt` : "-"}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-amber-700 dark:text-amber-400">
                              {d.earlyLeaveMin > 0 ? `${d.earlyLeaveMin} mnt` : "-"}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-rose-700 dark:text-rose-400">
                              {d.absentMin > 0 ? `${d.absentMin} mnt` : "-"}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono font-bold text-[var(--foreground)]">
                              {d.lateMin + d.earlyLeaveMin + d.absentMin} mnt
                            </td>
                            <td className="px-3 py-1.5 text-[var(--muted)]">
                              {d.status === "ABSENT"
                                ? "Absen"
                                : d.lateMin > 0 && d.earlyLeaveMin > 0
                                ? "Terlambat & Pulang Awal"
                                : d.lateMin > 0
                                ? "Terlambat"
                                : d.earlyLeaveMin > 0
                                ? "Pulang Awal"
                                : "1 Tap"}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "kartuLaporan" && (
            <div className="space-y-4">
              <div className="font-semibold text-[var(--foreground)]">Kartu Laporan Kehadiran Karyawan</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {paginatedEmployees.map((emp) => (
                  <div key={emp.employee.id} className="p-4 rounded border border-[var(--border)] bg-[var(--background)] space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                      <div>
                        <div className="font-bold text-sm text-[var(--foreground)]">{emp.employee.name}</div>
                        <div className="text-xs font-mono text-[var(--muted)]">PIN: {emp.employee.pin} | {emp.employee.departmentName}</div>
                      </div>
                      <div className="text-right text-xs">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Hadir: {emp.summary.presentDays}/{emp.summary.scheduledDays}
                        </div>
                        <div className="font-mono text-[var(--muted)]">
                          Real: {formatMinutesToDuration(emp.summary.realWorkMinutes)}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <div className="flex justify-between text-[var(--muted)]">
                        <span>Terlambat:</span>
                        <span className="font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.lateCount} kali ({emp.summary.lateMinutes} mnt)
                        </span>
                      </div>
                      <div className="flex justify-between text-[var(--muted)]">
                        <span>Pulang Awal:</span>
                        <span className="font-mono text-amber-700 dark:text-amber-400">
                          {emp.summary.earlyLeaveCount} kali ({emp.summary.earlyLeaveMinutes} mnt)
                        </span>
                      </div>
                      <div className="flex justify-between text-[var(--muted)]">
                        <span>Absen:</span>
                        <span className="font-mono text-rose-700 dark:text-rose-400">
                          {emp.summary.absentDays} hari
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pagination Toolbar: only shown when employees exceed 30 */}
        {totalEmployees > 30 && (
          <div className="px-5 py-3 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs no-print">
            <div className="flex items-center gap-2 text-[var(--muted)]">
              <span>Menampilkan:</span>
              <select
                aria-label="Jumlah per halaman"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)]"
              >
                <option value={30}>30 per halaman</option>
                <option value={50}>50 per halaman</option>
                <option value={100}>100 per halaman</option>
                <option value={totalEmployees}>Semua ({totalEmployees})</option>
              </select>
              <span>Total: {totalEmployees} karyawan</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[var(--muted)]">
                Halaman {currentPage} dari {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] disabled:opacity-40 hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="min-h-[32px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] disabled:opacity-40 hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function ReportsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="h-6 w-44 bg-[var(--border)] rounded" />
        <div className="h-4 w-72 bg-[var(--border)] rounded mt-1.5" />
      </div>

      <div className="h-48 bg-[var(--border)] rounded-md" />
      <div className="h-96 bg-[var(--border)] rounded-md" />
    </div>
  );
}
