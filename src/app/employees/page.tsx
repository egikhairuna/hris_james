import { id } from "@/lib/i18n/id";
import Link from "next/link";

export default function EmployeesPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.nav.employees}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Daftar karyawan aktif, departemen, dan kalender kehadiran bulanan.
          </p>
        </div>

        <Link
          href="/employees/pending"
          className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
        >
          {id.nav.pendingApproval}
        </Link>
      </div>

      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <div className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
          Tahap Milestone M5
        </div>
        <h2 className="text-base font-semibold text-[var(--foreground)] mt-3">
          Manajemen Karyawan & Kalender
        </h2>
        <p className="text-xs text-[var(--muted)] max-w-md mx-auto mt-1">
          Daftar 20 karyawan Departemen JAMES BOOGIE dan detail jadwal kerja akan aktif pada Milestone M5.
        </p>
      </div>
    </div>
  );
}
