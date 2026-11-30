import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { id } from "@/lib/i18n/id";
import { getPendingEmployeesData } from "./actions";
import { PendingList } from "./PendingList";

export const dynamic = "force-dynamic";

function PendingLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label={id.states.loading}>
      <div className="h-10 bg-[var(--border)] rounded-md w-1/4"></div>
      <div className="h-48 bg-[var(--card-bg)] border border-[var(--border)] rounded-md"></div>
    </div>
  );
}

async function PendingContent() {
  await connection();
  await requirePageSession();
  const { pendingEmployees, ignoredEmployees, departments, activeEmployees, error } =
    await getPendingEmployeesData();

  return (
    <div className="space-y-6">
      {error && (
        <div
          className="p-4 rounded-md border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm"
          role="alert"
        >
          {error}
        </div>
      )}

      <PendingList
        pendingEmployees={pendingEmployees}
        ignoredEmployees={ignoredEmployees || []}
        departments={departments}
        activeEmployees={activeEmployees}
      />
    </div>
  );
}

export default function PendingEmployeesPage() {
  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {id.pendingApproval.pageTitle}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              {id.pendingApproval.pageSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
              Menunggu ACC
            </span>
          </div>
        </div>
      </div>

      <Suspense fallback={<PendingLoadingSkeleton />}>
        <PendingContent />
      </Suspense>
    </div>
  );
}
