import { id } from "@/lib/i18n/id";

export default function SchedulesPage() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.nav.schedules}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Pengaturan jam shift kerja, pola mingguan, dan kalender hari libur nasional.
        </p>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
          Tahap Milestone M3
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Jadwal & Shift Kerja
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Shift default 09:00 - 18:00 (540 menit) sesuai laporan standar, template mingguan, dan per-month grid.
        </p>
      </div>
    </div>
  );
}
