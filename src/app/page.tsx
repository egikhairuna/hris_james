import { id } from "@/lib/i18n/id";
import Link from "next/link";

export default function HomePage() {
  // Initial live counts (all 0 until device pushes or seed loads)
  const stats = [
    { label: id.attendance.sudahMasuk, count: 0, color: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-200 dark:border-emerald-900" },
    { label: id.attendance.belumMasuk, count: 0, color: "text-slate-700 dark:text-slate-300", border: "border-slate-200 dark:border-slate-800" },
    { label: id.attendance.terlambat, count: 0, color: "text-amber-700 dark:text-amber-400", border: "border-amber-200 dark:border-amber-900" },
    { label: id.attendance.sudahPulang, count: 0, color: "text-blue-700 dark:text-blue-400", border: "border-blue-200 dark:border-blue-900" },
    { label: id.attendance.belumTerjadwal, count: 0, color: "text-slate-500 dark:text-slate-400", border: "border-slate-200 dark:border-slate-800" },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title & Operational Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.nav.liveBoard}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Monitoring kehadiran pegawai secara langsung dari terminal ADMS.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/employees/pending"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            <span>{id.nav.pendingApproval}</span>
            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
              0
            </span>
          </Link>
          <Link
            href="/reports"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
          >
            {id.actions.export}
          </Link>
        </div>
      </div>

      {/* Device Health Strip (Section 4.1) */}
      <section
        aria-label="Status Terminal Absensi"
        className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--foreground)]">Terminal ADMS:</span>
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            Menunggu Registrasi Device
          </span>
        </div>
        <div className="flex items-center gap-4 text-[var(--muted)]">
          <span>Koneksi: <strong className="text-[var(--foreground)] font-normal">HTTP /iclock/cdata</strong></span>
          <span>Aktivitas Terakhir: <strong className="text-[var(--foreground)] font-normal">Belum ada</strong></span>
        </div>
      </section>

      {/* Today Counts Grid */}
      <section aria-label="Ringkasan Kehadiran Hari Ini">
        <h2 className="sr-only">Statistik Kehadiran Hari Ini</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className={`p-4 rounded-md border ${stat.border} bg-[var(--card-bg)] flex flex-col justify-between`}
            >
              <div className="text-xs font-medium text-[var(--muted)]">
                {stat.label}
              </div>
              <div className={`text-2xl font-bold tabular-numbers mt-2 ${stat.color}`}>
                {stat.count}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Tap Ledger & Event Stream (Section 4.1) */}
      <section
        aria-label="Rekaman Tap Terkini"
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Rekaman Tap Masuk & Keluar Real-time
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Data masuk secara otomatis saat karyawan melakukan pemindaian sidik jari pada mesin.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--muted)]">
            [REAL DATA]
          </span>
        </div>

        {/* Empty State */}
        <div className="py-16 px-4 text-center">
          <div className="w-12 h-12 rounded-full bg-[var(--border)] text-[var(--muted)] mx-auto flex items-center justify-center" aria-hidden="true">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-sm font-semibold text-[var(--foreground)] mt-3">
            Belum ada rekaman tap hari ini
          </h3>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
            Data akan muncul secara real-time di sini begitu mesin absensi mengirimkan log kehadiran melalui push server.
          </p>
        </div>
      </section>
    </div>
  );
}
