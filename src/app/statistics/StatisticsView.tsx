"use client";

// Daily Statistics View Component
// Interactive date navigation, metric summaries, accessible SVG trend chart, and breakdown tables.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import { DailyStatisticsData, IncompleteItem, getDailyStatisticsData } from "./actions";
import { adjustEmployeeDayStatus } from "../employees/actions";
import { useCurrentUser } from "@/lib/auth-client";

interface StatisticsViewProps {
  initialData: DailyStatisticsData;
}

export function StatisticsView({ initialData }: StatisticsViewProps) {
  const { canMutate } = useCurrentUser();
  const [data, setData] = useState<DailyStatisticsData>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.selectedDate);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // Manual clock-out / tap completion modal for Daftar Tap Tidak Lengkap
  const [tapModal, setTapModal] = useState<{
    item: IncompleteItem | null;
    checkInTime: string;
    checkOutTime: string;
    reason: string;
  }>({
    item: null,
    checkInTime: "08:00",
    checkOutTime: "17:00",
    reason: "",
  });
  const [tapSaving, setTapSaving] = useState(false);
  const [tapError, setTapError] = useState<string | null>(null);

  const openTapModal = (item: IncompleteItem) => {
    setTapError(null);
    const normalizedTap = item.tapTime && item.tapTime !== "N/A" ? item.tapTime.replace(".", ":") : "";
    setTapModal({
      item,
      checkInTime: item.missingType === "KELUAR" ? (normalizedTap || "08:00") : "08:00",
      checkOutTime: item.missingType === "MASUK" ? (normalizedTap || "17:00") : "17:00",
      reason: "",
    });
  };

  const handleSaveManualTap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tapModal.item) return;
    setTapSaving(true);
    setTapError(null);
    try {
      const res = await adjustEmployeeDayStatus({
        employeeId: tapModal.item.employeeId,
        dateStr: data.selectedDate,
        statusType: "HADIR",
        checkInTime: tapModal.checkInTime,
        checkOutTime: tapModal.checkOutTime,
        reason: tapModal.reason.trim() || undefined,
      });
      if (!res.success) {
        setTapError(res.error || "Gagal melengkapi tap kehadiran.");
        return;
      }
      setTapModal({ item: null, checkInTime: "08:00", checkOutTime: "17:00", reason: "" });
      const updated = await getDailyStatisticsData(data.selectedDate);
      setData(updated);
    } catch (err: unknown) {
      setTapError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setTapSaving(false);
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label={id.statistics.incompleteList}
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {id.statistics.incompleteList}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Karyawan dengan 1 kali tap yang membutuhkan verifikasi atau penyesuaian.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 tabular-numbers">
              {data.incompleteList.length}
            </span>
          </div>

          {data.incompleteList.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--muted)]">
              Tidak ada rekaman tap yang tidak lengkap untuk tanggal ini.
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
                      Waktu Tap
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Kebutuhan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.incompleteList.map((item) => (
                    <tr key={item.pin} className="hover:bg-[var(--border)]/30">
                      <td className="px-4 py-2.5 font-mono text-[var(--muted)]">{item.pin}</td>
                      <td className="px-4 py-2.5 font-medium text-[var(--foreground)]">
                        {item.name}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--foreground)]">
                        {item.tapTime}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Perlu Tap {item.missingType}
                          </span>
                          {canMutate && (
                            <button
                              type="button"
                              onClick={() => openTapModal(item)}
                              className="inline-flex items-center px-2.5 py-1 rounded text-[11px] font-semibold border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--brand)] hover:text-[var(--brand)] transition-colors cursor-pointer"
                            >
                              Lengkapi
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
        </section>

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

      {/* Quick Manual Tap Completion Modal */}
      {tapModal.item && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stats-manual-tap-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div>
                <h3 id="stats-manual-tap-title" className="text-sm font-bold text-[var(--foreground)]">
                  Lengkapi Tap Kehadiran
                </h3>
                <p className="text-[var(--muted)] mt-0.5">
                  {tapModal.item.name} ({data.selectedDate})
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTapModal({ item: null, checkInTime: "08:00", checkOutTime: "17:00", reason: "" })
                }
                disabled={tapSaving}
                aria-label="Tutup dialog"
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ✕
              </button>
            </div>

            {tapError && (
              <div
                role="alert"
                className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 font-medium"
              >
                {tapError}
              </div>
            )}

            <form onSubmit={handleSaveManualTap} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="stats-checkin" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jam Masuk (WIB)
                  </label>
                  <input
                    id="stats-checkin"
                    type="time"
                    required
                    value={tapModal.checkInTime}
                    onChange={(e) =>
                      setTapModal((prev) => ({ ...prev, checkInTime: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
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
                    value={tapModal.checkOutTime}
                    onChange={(e) =>
                      setTapModal((prev) => ({ ...prev, checkOutTime: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stats-tap-reason" className="block font-semibold text-[var(--foreground)] mb-1">
                  Keterangan / Alasan (Opsional):
                </label>
                <input
                  id="stats-tap-reason"
                  type="text"
                  value={tapModal.reason}
                  onChange={(e) => setTapModal((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="Misal: Lupa tap pulang, konfirmasi ke HR..."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() =>
                    setTapModal({ item: null, checkInTime: "08:00", checkOutTime: "17:00", reason: "" })
                  }
                  disabled={tapSaving}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={tapSaving}
                  className="min-h-[38px] px-4 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {tapSaving ? "Menyimpan..." : "Simpan Tap"}
                </button>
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
