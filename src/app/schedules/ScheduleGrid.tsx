"use client";

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import { assignScheduleCell } from "./actions";
import { ShiftItem } from "./ShiftManager";

export interface EmployeeScheduleItem {
  id: string;
  pin: string;
  name: string;
  departmentName: string;
}

export interface AssignmentItem {
  id: string;
  employeeId: string;
  dateStr: string;
  shiftId: string | null;
  specialCode: string | null;
}

export interface HolidayItem {
  id: string;
  name: string;
  dateStr: string;
}

const INDONESIAN_DAY_ABBR = ["MIN", "SEN", "SIL", "RAB", "KAM", "JUM", "SAB"];

export function ScheduleGrid({
  employees,
  assignments,
  shifts = [],
  holidays,
  year,
  month,
  daysInMonth,
}: {
  employees: EmployeeScheduleItem[];
  assignments: AssignmentItem[];
  shifts?: ShiftItem[];
  holidays: HolidayItem[];
  year: number;
  month: number;
  daysInMonth: number;
}) {
  const [editingCell, setEditingCell] = useState<{
    employeeId: string;
    employeeName: string;
    day: number;
    currentCode: string;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  // Create lookup map for assignments: `${employeeId}_${day}` -> code
  const assignmentMap: Record<string, string> = {};
  for (const a of assignments) {
    const day = parseInt(a.dateStr.split("-")[2], 10);
    const foundShift = a.shiftId ? shifts.find((s) => s.id === a.shiftId) : null;
    const code = a.specialCode || (foundShift ? foundShift.code : (a.shiftId ? "1" : "1"));
    assignmentMap[`${a.employeeId}_${day}`] = code;
  }

  // Pre-calculate weekday abbreviation for each day 1..N
  const dayHeaders = Array.from({ length: daysInMonth }, (_, idx) => {
    const day = idx + 1;
    const dateObj = new Date(Date.UTC(year, month - 1, day));
    const dayOfWeek = dateObj.getUTCDay();
    return {
      day,
      abbr: INDONESIAN_DAY_ABBR[dayOfWeek],
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    };
  });

  function handleCellClick(emp: EmployeeScheduleItem, day: number) {
    // Default is "1" matching sample
    const currentCode = assignmentMap[`${emp.id}_${day}`] || "1";
    setEditingCell({
      employeeId: emp.id,
      employeeName: emp.name,
      day,
      currentCode,
    });
  }

  function handleSetCode(code: string) {
    if (!editingCell) return;
    const dateStr = `${year}-${month.toString().padStart(2, "0")}-${editingCell.day.toString().padStart(2, "0")}`;

    startTransition(async () => {
      await assignScheduleCell(editingCell.employeeId, dateStr, code);
      setEditingCell(null);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
        <div>
          <h2 className="text-base font-semibold text-[var(--foreground)]">
            {id.schedules.monthlyGrid}
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Periode: September 2026 (30 Hari) | Departemen: JAMES BOOGIE
          </p>
        </div>
        <div className="text-xs bg-[var(--background)] px-3 py-1.5 rounded border border-[var(--border)] font-medium text-[var(--muted)]">
          {id.schedules.legend}
        </div>
      </div>

      <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-x-auto shadow-sm">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] text-[10px] font-semibold text-center">
              <th className="p-2 text-left sticky left-0 z-20 bg-[var(--background)] min-w-[70px]">
                ID
              </th>
              <th className="p-2 text-left sticky left-[70px] z-20 bg-[var(--background)] min-w-[140px]">
                Nama
              </th>
              {dayHeaders.map((dh) => (
                <th
                  key={`abbr-${dh.day}`}
                  className={`p-1.5 w-8 font-mono ${
                    dh.isWeekend ? "text-rose-600 dark:text-rose-400" : ""
                  }`}
                >
                  {dh.abbr}
                </th>
              ))}
            </tr>
            <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] text-[11px] font-bold text-center">
              <th className="p-2 text-left sticky left-0 z-20 bg-[var(--background)]"></th>
              <th className="p-2 text-left sticky left-[70px] z-20 bg-[var(--background)]"></th>
              {dayHeaders.map((dh) => (
                <th
                  key={`day-${dh.day}`}
                  className={`p-1.5 w-8 tabular-numbers ${
                    dh.isWeekend ? "text-rose-600 dark:text-rose-400" : ""
                  }`}
                >
                  {dh.day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] text-[var(--foreground)]">
            {employees.length === 0 ? (
              <tr>
                <td
                  colSpan={daysInMonth + 2}
                  className="p-8 text-center text-sm text-[var(--muted)]"
                >
                  Belum ada karyawan aktif untuk ditampilkan pada matriks jadwal.
                </td>
              </tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-[var(--background)]">
                  <td className="p-2 font-mono font-semibold tabular-numbers text-[var(--brand)] sticky left-0 z-10 bg-[var(--card-bg)] border-r border-[var(--border)]">
                    {emp.pin}
                  </td>
                  <td className="p-2 font-medium truncate max-w-[150px] sticky left-[70px] z-10 bg-[var(--card-bg)] border-r border-[var(--border)]">
                    {emp.name}
                  </td>
                  {dayHeaders.map((dh) => {
                    const code = assignmentMap[`${emp.id}_${dh.day}`] || "1";
                    const isSpecial = code === "25" || code === "26";
                    const isOff = code === "" || code === "LIBUR";

                    return (
                      <td
                        key={`cell-${emp.id}-${dh.day}`}
                        onClick={() => handleCellClick(emp, dh.day)}
                        className={`p-1 text-center font-mono font-semibold cursor-pointer border-r border-[var(--border)] hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors ${
                          isSpecial
                            ? "bg-amber-100/60 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                            : isOff
                            ? "text-[var(--muted)]"
                            : "text-[var(--foreground)]"
                        }`}
                        title={`Klik untuk ubah jadwal ${emp.name} tgl ${dh.day}`}
                      >
                        {isOff ? "-" : code}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            className="w-full max-w-xs bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-5 space-y-4 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-edit-title"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
              <h3
                id="quick-edit-title"
                className="text-sm font-semibold text-[var(--foreground)]"
              >
                Ubah Jadwal: Tgl {editingCell.day}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="text-[var(--muted)] hover:text-[var(--foreground)]"
                aria-label="Tutup"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[var(--muted)]">
              Karyawan: <span className="font-semibold text-[var(--foreground)]">{editingCell.employeeName}</span>
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {shifts.length > 0 ? (
                shifts.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSetCode(String(s.code))}
                    disabled={isPending}
                    className="p-2.5 rounded-md border border-[var(--border)] font-semibold bg-[var(--card-bg)] hover:bg-[var(--background)] text-left"
                  >
                    <span className="font-bold text-[var(--brand)] block">Shift {s.code}</span>
                    <span className="text-[10px] text-[var(--muted)]">{s.startTime} - {s.endTime}</span>
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => handleSetCode("1")}
                  disabled={isPending}
                  className="p-2.5 rounded-md border border-[var(--border)] font-semibold bg-[var(--card-bg)] hover:bg-[var(--background)] text-left"
                >
                  <span className="font-bold text-[var(--brand)] block">Shift 1</span>
                  <span className="text-[10px] text-[var(--muted)]">09:00 - 18:00</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleSetCode("25")}
                disabled={isPending}
                className="p-2.5 rounded-md border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold text-left"
              >
                <span className="font-bold block">25 (Cuti)</span>
                <span className="text-[10px] text-[var(--muted)]">Izin Cuti</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetCode("26")}
                disabled={isPending}
                className="p-2.5 rounded-md border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-semibold text-left"
              >
                <span className="font-bold block">26 (Keluar)</span>
                <span className="text-[10px] text-[var(--muted)]">Dinas Luar</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetCode("")}
                disabled={isPending}
                className="p-2.5 rounded-md border border-[var(--border)] font-semibold bg-[var(--background)] text-[var(--muted)] hover:text-[var(--foreground)] text-left"
              >
                <span className="font-bold block">Libur</span>
                <span className="text-[10px] text-[var(--muted)]">Hari Libur</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
