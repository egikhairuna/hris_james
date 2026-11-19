import { id } from "@/lib/i18n/id";

export default function StatisticsPage() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.nav.dailyStats}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Statistik kehadiran, keterlambatan, pulang awal, dan tren kehadiran departemen.
        </p>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
          Tahap Milestone M4
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Modul Statistik Harian
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Visualisasi data analitik kehadiran, rata-rata keterlambatan, dan daftar tidak lengkap akan aktif setelah engine kalkulasi selesai.
        </p>
      </div>
    </div>
  );
}
