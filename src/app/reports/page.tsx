import { id } from "@/lib/i18n/id";

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.nav.reports}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Pratinjau data dan ekspor file laporan ke format Excel XLSX dan XLS BIFF8 legacy.
        </p>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
          Tahap Milestone M6
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Ekspor Laporan Standar Excel
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Generator 5 jenis lembar laporan (Jadwal Info, Stat. Absen, Lap. Log Absen, Exception Stat., dan Kartu Laporan) sesuai docs/export-spec.md.
        </p>
      </div>
    </div>
  );
}
