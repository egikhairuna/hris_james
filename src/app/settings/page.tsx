import { id } from "@/lib/i18n/id";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.nav.settings}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Konfigurasi zona waktu, toleransi keterlambatan, jendela duplikasi tap, dan hak akses pengguna.
        </p>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
          Tahap Milestone M5
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Pengaturan Sistem & Hak Akses
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Pengaturan zona waktu default Asia/Jakarta, aturan lembur (default OFF), dan viewer audit log akses data.
        </p>
      </div>
    </div>
  );
}
