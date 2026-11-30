import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { id } from "@/lib/i18n/id";
import { getSchedulesData } from "./actions";
import { ShiftManager } from "./ShiftManager";
import { ScheduleGrid } from "./ScheduleGrid";

export const dynamic = "force-dynamic";

function SchedulesLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label={id.states.loading}>
      <div className="h-10 bg-[var(--border)] rounded-md w-1/4"></div>
      <div className="h-36 bg-[var(--card-bg)] border border-[var(--border)] rounded-md"></div>
      <div className="h-64 bg-[var(--card-bg)] border border-[var(--border)] rounded-md"></div>
    </div>
  );
}

async function SchedulesContent() {
  await connection();
  await requirePageSession();
  const { shifts, employees, assignments, holidays, year, month, daysInMonth, error } =
    await getSchedulesData(2026, 9);

  return (
    <div className="space-y-8">
      {error && (
        <div
          className="p-4 rounded-md border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm"
          role="alert"
        >
          {error}
        </div>
      )}

      <section aria-labelledby="shifts-heading">
        <ShiftManager shifts={shifts} />
      </section>

      <section aria-labelledby="grid-heading" className="pt-4 border-t border-[var(--border)]">
        <ScheduleGrid
          employees={employees}
          assignments={assignments}
          shifts={shifts}
          holidays={holidays}
          year={year}
          month={month}
          daysInMonth={daysInMonth}
        />
      </section>
    </div>
  );
}

export default function SchedulesPage() {
  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {id.schedules.pageTitle}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              {id.schedules.pageSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
              Shift 1 (09:00 - 18:00)
            </span>
          </div>
        </div>
      </div>

      <Suspense fallback={<SchedulesLoadingSkeleton />}>
        <SchedulesContent />
      </Suspense>
    </div>
  );
}
