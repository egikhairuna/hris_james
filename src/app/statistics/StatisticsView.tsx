"use client";

// Daily Statistics View Component
// Interactive date navigation, metric summaries, accessible SVG trend chart, and breakdown tables.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import { DailyStatisticsData, getDailyStatisticsData } from "./actions";
import { adjustEmployeeDayStatus } from "../employees/actions";
import { useCurrentUser } from "@/lib/auth-client";
import type { EmployeeReportRecord, ReportDayData } from "@/server/reports/types";

interface StatisticsViewProps {
  initialData: DailyStatisticsData;
}

export function StatisticsView({ initialData }: StatisticsViewProps) {
  const { canMutate } = useCurrentUser();
  const [data, setData] = useState<DailyStatisticsData>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.selectedDate);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const todayWibStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // Interactive cell edit modal for Monthly Attendance Matrix
  const [cellModal, setCellModal] = useState<{
    employeeId: string;
    employeeName: string;
    dateStr: string;
    dayLabel: string;
    statusType: "HADIR" | "SAKIT" | "IZIN" | "LIBUR";
    checkInTime: string;
    checkOutTime: string;
    reason: string;
  } | null>(null);
  const [cellSaving, setCellSaving] = useState(false);
  const [cellError, setCellError] = useState<string | null>(null);

  const openCellModal = (emp: EmployeeReportRecord, day: ReportDayData) => {
    if (!canMutate) return;
    setCellError(null);
    const flags = day.flags || [];
    let defaultType: "HADIR" | "SAKIT" | "IZIN" | "LIBUR" = "HADIR";
    if (flags.includes("SAKIT")) defaultType = "SAKIT";
    else if (flags.includes("IZIN")) defaultType = "IZIN";
    else if (flags.includes("LIBUR")) defaultType = "LIBUR";

    const firstRaw = day.firstIn || day.allPunches[0] || "";
    const lastRaw = day.lastOut || (day.allPunches.length > 1 ? day.allPunches[day.allPunches.length - 1] : "");
    const firstNorm = firstRaw ? firstRaw.replace(".", ":") : "08:00";
    const lastNorm = lastRaw ? lastRaw.replace(".", ":") : "17:00";

    setCellModal({
      employeeId: emp.employee.id,
      employeeName: emp.employee.name,
      dateStr: day.dateStr,
      dayLabel: `${String(day.day).padStart(2, "0")} ${day.dayName}`,
      statusType: defaultType,
      checkInTime: firstNorm,
      checkOutTime: lastNorm,
      reason: "",
    });
  };

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cellModal) return;
    setCellSaving(true);
    setCellError(null);
    try {
      const res = await adjustEmployeeDayStatus({
        employeeId: cellModal.employeeId,
        dateStr: cellModal.dateStr,
        statusType: cellModal.statusType,
        checkInTime: cellModal.statusType === "HADIR" ? cellModal.checkInTime : undefined,
        checkOutTime: cellModal.statusType === "HADIR" ? cellModal.checkOutTime : undefined,
        reason: cellModal.reason.trim() || undefined,
      });
      if (!res.success) {
        setCellError(res.error || "Gagal menyimpan perubahan kehadiran.");
        return;
      }
      setCellModal(null);
      const updated = await getDailyStatisticsData(data.selectedDate);
      setData(updated);
    } catch (err: unknown) {
      setCellError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setCellSaving(false);
    }
  };

  const handleResetCell = async () => {
    if (!cellModal) return;
    setCellSaving(true);
    setCellError(null);
    try {
      const res = await adjustEmployeeDayStatus({
        employeeId: cellModal.employeeId,
        dateStr: cellModal.dateStr,
        statusType: "RESET",
      });
      if (!res.success) {
        setCellError(res.error || "Gagal mereset status kehadiran.");
        return;
      }
      setCellModal(null);
      const updated = await getDailyStatisticsData(data.selectedDate);
      setData(updated);
    } catch (err: unknown) {
      setCellError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setCellSaving(false);
    }
  };

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    startTransition(async () => {
      const updated = await getDailyStatisticsData(newDate);
      setData(updated);
      router.replace(`/statistics?date=${newDate}`, { scroll: false });
    });
  };

  // Quick Presets
  const handleQuickPreset = (preset: "today" | "sample") => {
    if (preset === "today") {
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      handleDateChange(today);
    } else if (preset === "sample") {
      handleDateChange("2026-09-01");
    }
  };

  // SVG Chart Calculations
  const chartWidth = 760;
  const chartHeight = 180;
  const paddingX = 40;
  const paddingY = 24;
  const usableWidth = chartWidth - paddingX * 2;
  const usableHeight = chartHeight - paddingY * 2;

  const trend = data.trend30Days;
  const points = trend.map((t, idx) => {
    const x = paddingX + (idx / Math.max(trend.length - 1, 1)) * usableWidth;
    const y = chartHeight - paddingY - (t.rate / 100) * usableHeight;
    return { x, y, ...t };
  });

  const pathD = points.reduce((acc, pt, idx) => {
    return `${acc} ${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  }, "");

  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${(chartHeight - paddingY).toFixed(
          1
        )} L ${points[0].x.toFixed(1)} ${(chartHeight - paddingY).toFixed(1)} Z`
      : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.statistics.pageTitle}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            {id.statistics.pageSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label htmlFor="stats-date-picker" className="text-xs font-semibold text-[var(--foreground)]">
              {id.statistics.selectDate}:
            </label>
            <input
              id="stats-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              disabled={isPending}
              className="min-h-[44px] px-3 py-2 text-xs font-mono rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--card-bg)] p-0.5">
            <button
              type="button"
              onClick={() => handleQuickPreset("today")}
              disabled={isPending}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset("sample")}
              disabled={isPending}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
              title="Lihat data sampel laporan September 2026"
            >
              Sampel (01/09)
            </button>
          </div>
        </div>
      </div>

      {isPending && (
        <div className="p-3 text-center text-xs font-medium text-[var(--brand)] bg-blue-50 dark:bg-blue-950/40 rounded border border-blue-200 dark:border-blue-900">
          Memperbarui data statistik untuk tanggal {selectedDate}...
        </div>
      )}

      <section aria-label="Ringkasan Indikator Kinerja">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div className="text-xs font-medium text-[var(--muted)]">
              {id.statistics.attendanceRate}
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold tabular-numbers text-emerald-700 dark:text-emerald-400">
                {data.attendanceRate}%
              </span>
              <span className="text-xs text-[var(--muted)] tabular-numbers">
                ({data.presentCount} dari {data.scheduledCount})
              </span>
            </div>
          </div>

          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div className="text-xs font-medium text-[var(--muted)]">
              {id.statistics.avgLateMinutes}
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold tabular-numbers text-amber-700 dark:text-amber-400">
                {data.avgLateMinutes}
              </span>
              <span className="text-xs text-[var(--muted)]">
                mnt ({data.lateCount} pegawai)
              </span>
            </div>
          </div>

          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div className="text-xs font-medium text-[var(--muted)]">
              {id.statistics.earlyLeaveCount}
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold tabular-numbers text-blue-700 dark:text-blue-400">
                {data.earlyLeaveCount}
              </span>
              <span className="text-xs text-[var(--muted)]">
                kali (rata-rata {data.avgEarlyMinutes} mnt)
              </span>
            </div>
          </div>

          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div className="text-xs font-medium text-[var(--muted)]">
              {id.statistics.incompleteCount}
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold tabular-numbers text-rose-700 dark:text-rose-400">
                {data.incompleteCount}
              </span>
              <span className="text-xs text-[var(--muted)]">perlu review</span>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label={id.statistics.trend30Days}
        className="p-5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.statistics.trend30Days}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Persentase kehadiran harian selama 30 hari hingga tanggal {data.selectedDate}.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--muted)]">30 Hari Terakhir</span>
        </div>

        {trend.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--muted)]">
            Belum ada data rekaman untuk rentang waktu ini.
          </div>
        ) : (
          <div>
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-44 text-xs select-none"
                role="img"
                aria-label={`Grafik garis tingkat kehadiran 30 hari, rata-rata ${data.attendanceRate} persen pada tanggal terpilih`}
              >
                <title>Grafik Tren Kehadiran 30 Hari</title>
                <desc>
                  Menampilkan grafik garis tingkat kehadiran dari {trend[0]?.date} sampai{" "}
                  {trend[trend.length - 1]?.date}.
                </desc>

                <defs>
                  <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="var(--brand)" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0, 50, 100].map((val) => {
                  const y = chartHeight - paddingY - (val / 100) * usableHeight;
                  return (
                    <g key={val}>
                      <line
                        x1={paddingX}
                        y1={y}
                        x2={chartWidth - paddingX}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray={val === 0 ? undefined : "3 3"}
                        strokeWidth="1"
                      />
                      <text
                        x={paddingX - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[var(--muted)] text-[10px] font-mono"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {areaD && <path d={areaD} fill="url(#trendGradient)" />}
                {pathD && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {points.map((pt) => (
                  <g key={pt.date} className="group">
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={pt.date === data.selectedDate ? 4.5 : 2.5}
                      className={
                        pt.date === data.selectedDate
                          ? "fill-emerald-600 stroke-[var(--card-bg)] stroke-2"
                          : "fill-[var(--brand)] stroke-[var(--card-bg)] stroke-1"
                      }
                    />
                  </g>
                ))}

                {points.length > 0 && (
                  <>
                    <text
                      x={points[0].x}
                      y={chartHeight - 4}
                      className="fill-[var(--muted)] text-[10px] font-mono"
                      textAnchor="start"
                    >
                      {points[0].label}
                    </text>
                    <text
                      x={points[Math.floor(points.length / 2)].x}
                      y={chartHeight - 4}
                      className="fill-[var(--muted)] text-[10px] font-mono"
                      textAnchor="middle"
                    >
                      {points[Math.floor(points.length / 2)].label}
                    </text>
                    <text
                      x={points[points.length - 1].x}
                      y={chartHeight - 4}
                      className="fill-[var(--muted)] text-[10px] font-mono"
                      textAnchor="end"
                    >
                      {points[points.length - 1].label}
                    </text>
                  </>
                )}
              </svg>
            </div>

            <table className="sr-only">
              <caption>Tabel data tingkat kehadiran 30 hari terakhir</caption>
              <thead>
                <tr>
                  <th scope="col">Tanggal</th>
                  <th scope="col">Tingkat Kehadiran</th>
                  <th scope="col">Hadir</th>
                  <th scope="col">Terjadwal</th>
                </tr>
              </thead>
              <tbody>
                {trend.map((t) => (
                  <tr key={t.date}>
                    <td>{t.date}</td>
                    <td>{t.rate}%</td>
                    <td>{t.present}</td>
                    <td>{t.scheduled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Full-Width Interactive Monthly Attendance Matrix */}
      {data.monthlyMatrix && (
        <section
          aria-label="Matriks Detail Absensi Bulanan"
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Lap. Detail Absensi ({data.monthlyMatrix.dateRangeStr})
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {canMutate
                  ? "Klik sel tanggal mana saja untuk melengkapi tap pulang/masuk atau mengubah status Sakit, Izin, dan Libur. Sel kuning menandakan 1 tap yang belum lengkap di hari sebelumnya."
                  : "Ringkasan waktu tap masuk dan keluar seluruh pegawai aktif selama 1 bulan."}
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--muted)] shrink-0">
              {data.monthlyMatrix.employees.length} Karyawan | {data.monthlyMatrix.daysList.length} Hari
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                  <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)] w-12 font-mono">
                    ID
                  </th>
                  <th
                    scope="col"
                    rowSpan={2}
                    className="px-3 py-2 border-r border-[var(--border)] min-w-[165px] sticky left-0 z-10 bg-[var(--background)]"
                  >
                    Nama
                  </th>
                  <th scope="col" rowSpan={2} className="px-3 py-2 border-r border-[var(--border)] min-w-[140px]">
                    Departemen
                  </th>
                  {data.monthlyMatrix.daysList.map((d) => (
                    <th
                      key={d.day}
                      scope="col"
                      className={`px-2 py-1 text-center font-mono border-r border-[var(--border)] min-w-[64px] ${
                        d.dateStr === data.selectedDate
                          ? "bg-blue-50 dark:bg-blue-950/40 text-[var(--brand)] font-bold"
                          : ""
                      }`}
                    >
                      {d.day}
                    </th>
                  ))}
                </tr>
                <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                  {data.monthlyMatrix.daysList.map((d) => (
                    <th
                      key={d.day}
                      scope="col"
                      className={`px-2 py-1 text-center font-mono text-[10px] border-r border-[var(--border)] ${
                        d.dayName === "SAB" || d.dayName === "MIN"
                          ? "text-rose-500 dark:text-rose-400"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      {d.dayName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.monthlyMatrix.employees.map((emp) => (
                  <tr key={emp.employee.id} className="hover:bg-[var(--border)]/25">
                    <td className="px-3 py-2 font-mono font-medium border-r border-[var(--border)] text-[var(--muted)]">
                      {emp.employee.pin}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[var(--foreground)] border-r border-[var(--border)] whitespace-nowrap sticky left-0 z-10 bg-[var(--card-bg)]">
                      {emp.employee.name}
                    </td>
                    <td className="px-3 py-2 text-[var(--muted)] border-r border-[var(--border)] whitespace-nowrap">
                      {emp.employee.departmentName}
                    </td>
                    {emp.days.map((d) => {
                      const flags = d.flags || [];
                      const isSakit = flags.includes("SAKIT");
                      const isIzin = flags.includes("IZIN");
                      const isLibur = flags.includes("LIBUR");
                      const isPastIncomplete =
                        !isSakit &&
                        !isIzin &&
                        !isLibur &&
                        !flags.includes("MANUAL_TAP_COMPLETED") &&
                        d.dateStr < todayWibStr &&
                        d.allPunches.length === 1;

                      let content: React.ReactNode = d.allPunches.length > 0 ? d.allPunches.join("\n") : "-";
                      if (isSakit) {
                        content = (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                            Sakit
                          </span>
                        );
                      } else if (isIzin) {
                        content = (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            Izin
                          </span>
                        );
                      } else if (isLibur) {
                        content = (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
                            Libur
                          </span>
                        );
                      }

                      return (
                        <td
                          key={d.day}
                          onClick={() => openCellModal(emp, d)}
                          title={
                            canMutate
                              ? `${emp.employee.name} (${d.dateStr}) - Klik untuk lengkapi tap / ubah status`
                              : `${emp.employee.name} (${d.dateStr})`
                          }
                          className={`px-2 py-1.5 text-center font-mono text-[11px] border-r border-[var(--border)] whitespace-pre-line leading-tight transition-colors ${
                            canMutate ? "cursor-pointer hover:bg-blue-500/15" : ""
                          } ${
                            isPastIncomplete
                              ? "bg-amber-100/70 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 ring-1 ring-inset ring-amber-400/70 font-semibold"
                              : "text-[var(--foreground)]"
                          }`}
                        >
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6">
        <section
          aria-label={id.statistics.absentList}
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {id.statistics.absentList}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Karyawan yang terjadwal namun tidak memiliki rekaman kehadiran.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 tabular-numbers">
              {data.absentList.length}
            </span>
          </div>

          {data.absentList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--muted)]">
              Semua karyawan yang terjadwal hadir pada tanggal ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-4 py-2.5">
                      PIN
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Departemen
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.absentList.map((item) => (
                    <tr key={item.pin} className="hover:bg-[var(--border)]/30">
                      <td className="px-4 py-2.5 font-mono text-[var(--muted)]">{item.pin}</td>
                      <td className="px-4 py-2.5 font-medium text-[var(--foreground)]">
                        {item.name}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--muted)]">{item.department}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label={id.statistics.topLate}
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)]">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.statistics.topLate}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Akumulasi keterlambatan tertinggi dalam 30 hari terakhir.
            </p>
          </div>

          {data.topLateEmployees.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--muted)]">
              Tidak ada catatan keterlambatan dalam 30 hari terakhir.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-4 py-2.5">
                      PIN
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right">
                      Frekuensi
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right">
                      Total Menit
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.topLateEmployees.map((emp) => (
                    <tr key={emp.pin} className="hover:bg-[var(--border)]/30">
                      <td className="px-4 py-2.5 font-mono text-[var(--muted)]">{emp.pin}</td>
                      <td className="px-4 py-2.5 font-medium text-[var(--foreground)]">
                        {emp.name}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {emp.lateCount} kali
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--foreground)]">
                        {emp.totalLateMinutes} mnt
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section
          aria-label={id.statistics.departmentBreakdown}
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)]">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.statistics.departmentBreakdown}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Rincian kehadiran per departemen pada tanggal terpilih ({data.selectedDate}).
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-4 py-2.5">
                    Departemen
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-center">
                    Terjadwal
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-center">
                    Hadir
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-center">
                    Terlambat
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right">
                    Tingkat
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.departmentBreakdown.map((dept) => (
                  <tr key={dept.name} className="hover:bg-[var(--border)]/30">
                    <td className="px-4 py-2.5 font-medium text-[var(--foreground)]">
                      {dept.name}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-[var(--muted)]">
                      {dept.scheduled}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-medium text-emerald-700 dark:text-emerald-400">
                      {dept.present}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-amber-700 dark:text-amber-400">
                      {dept.late}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[var(--foreground)]">
                      {dept.rate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Interactive Matrix Cell Modal (Lengkapi Tap / Sakit / Izin / Libur / Reset) */}
      {cellModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stats-matrix-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div>
                <h3 id="stats-matrix-modal-title" className="text-sm font-bold text-[var(--foreground)]">
                  Ubah Status Kehadiran
                </h3>
                <p className="text-[var(--muted)] mt-0.5">
                  {cellModal.employeeName} ({cellModal.dateStr} / {cellModal.dayLabel})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCellModal(null)}
                disabled={cellSaving}
                aria-label="Tutup dialog"
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ✕
              </button>
            </div>

            {cellError && (
              <div
                role="alert"
                className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 font-medium"
              >
                {cellError}
              </div>
            )}

            <form onSubmit={handleSaveCell} className="space-y-4">
              <div className="space-y-2">
                <label className="block font-semibold text-[var(--foreground)]">
                  Pilih Kategori Kehadiran:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCellModal((prev) => (prev ? { ...prev, statusType: "HADIR" } : null))}
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      cellModal.statusType === "HADIR"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 ring-2 ring-emerald-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">✅</div>
                    Lengkapi Tap (Hadir)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCellModal((prev) => (prev ? { ...prev, statusType: "SAKIT" } : null))}
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      cellModal.statusType === "SAKIT"
                        ? "border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200 ring-2 ring-purple-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">🩺</div>
                    Sakit
                  </button>
                  <button
                    type="button"
                    onClick={() => setCellModal((prev) => (prev ? { ...prev, statusType: "IZIN" } : null))}
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      cellModal.statusType === "IZIN"
                        ? "border-sky-600 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200 ring-2 ring-sky-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">📝</div>
                    Izin
                  </button>
                  <button
                    type="button"
                    onClick={() => setCellModal((prev) => (prev ? { ...prev, statusType: "LIBUR" } : null))}
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      cellModal.statusType === "LIBUR"
                        ? "border-slate-600 bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 ring-2 ring-slate-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">🗓️</div>
                    Libur
                  </button>
                </div>
              </div>

              {cellModal.statusType === "HADIR" && (
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-md border border-[var(--border)] bg-[var(--background)]">
                  <div>
                    <label htmlFor="stats-checkin" className="block font-semibold text-[var(--foreground)] mb-1">
                      Jam Masuk (WIB)
                    </label>
                    <input
                      id="stats-checkin"
                      type="time"
                      required
                      value={cellModal.checkInTime}
                      onChange={(e) =>
                        setCellModal((prev) => (prev ? { ...prev, checkInTime: e.target.value } : null))
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                  <div>
                    <label htmlFor="stats-checkout" className="block font-semibold text-[var(--foreground)] mb-1">
                      Jam Keluar (WIB)
                    </label>
                    <input
                      id="stats-checkout"
                      type="time"
                      required
                      value={cellModal.checkOutTime}
                      onChange={(e) =>
                        setCellModal((prev) => (prev ? { ...prev, checkOutTime: e.target.value } : null))
                      }
                      className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="stats-tap-reason" className="block font-semibold text-[var(--foreground)] mb-1">
                  Keterangan / Alasan (Opsional):
                </label>
                <input
                  id="stats-tap-reason"
                  type="text"
                  value={cellModal.reason}
                  onChange={(e) =>
                    setCellModal((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                  }
                  placeholder={
                    cellModal.statusType === "HADIR"
                      ? "Misal: Lupa tap pulang, konfirmasi ke HR..."
                      : "Misal: Surat dokter, urusan keluarga, libur shift sales..."
                  }
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)]"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={handleResetCell}
                  disabled={cellSaving}
                  className="text-xs text-[var(--muted)] hover:text-rose-600 underline font-medium cursor-pointer"
                >
                  Reset ke Data Mesin
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCellModal(null)}
                    disabled={cellSaving}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={cellSaving}
                    className="min-h-[38px] px-4 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {cellSaving ? "Menyimpan..." : "Simpan Status"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function StatisticsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="h-6 w-44 bg-[var(--border)] rounded" />
          <div className="h-4 w-80 bg-[var(--border)] rounded mt-1.5" />
        </div>
        <div className="h-10 w-48 bg-[var(--border)] rounded" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-[var(--border)] rounded-md" />
        ))}
      </div>

      <div className="h-56 bg-[var(--border)] rounded-md" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-48 bg-[var(--border)] rounded-md" />
        <div className="h-48 bg-[var(--border)] rounded-md" />
      </div>
    </div>
  );
}
