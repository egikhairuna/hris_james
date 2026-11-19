import { id } from "@/lib/i18n/id";

export default function PendingEmployeesPage() {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          Antrean Karyawan Menunggu Persetujuan ({id.nav.pendingApproval})
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          Karyawan baru yang didaftarkan pada mesin terminal untuk disetujui, diberi nama, dan jadwal kerja.
        </p>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
          Tahap Milestone M2
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Antrean Menunggu ACC
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Antrean PIN baru dari ADMS dengan opsi Setujui, Gabungkan PIN, dan Backfill riwayat absen otomatis.
        </p>
      </div>
    </div>
  );
}
