export function SettingsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Memuat pengaturan">
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded mb-2" />
        <div className="h-4 w-96 bg-slate-100 dark:bg-slate-800/60 rounded" />
      </div>

      <div className="flex gap-2 border-b border-[var(--border)] pb-2">
        <div className="h-9 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-9 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-9 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
      </div>

      <div className="p-6 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-6">
        <div className="space-y-2">
          <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-4 w-64 bg-slate-100 dark:bg-slate-800/60 rounded" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-20 bg-slate-100 dark:bg-slate-800/40 rounded" />
          <div className="h-20 bg-slate-100 dark:bg-slate-800/40 rounded" />
          <div className="h-20 bg-slate-100 dark:bg-slate-800/40 rounded" />
          <div className="h-20 bg-slate-100 dark:bg-slate-800/40 rounded" />
        </div>
      </div>
    </div>
  );
}
