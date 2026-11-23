"use client";

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import {
  approvePendingEmployee,
  mergePendingEmployee,
  ignorePendingEmployee,
  bulkApprovePendingEmployees,
} from "./actions";
import { useCurrentUser } from "@/lib/auth-client";

export interface PendingEmployeeItem {
  id: string;
  pin: string;
  name: string;
  departmentId: string | null;
  departmentName: string | null;
  createdAt: string;
  punchCount: number;
  firstSeen: string | null;
  lastSeen: string | null;
}

export interface DepartmentItem {
  id: string;
  name: string;
}

export interface ActiveEmployeeItem {
  id: string;
  pin: string;
  name: string;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function ApproveModal({
  employee,
  departments,
  onClose,
}: {
  employee: PendingEmployeeItem;
  departments: DepartmentItem[];
  onClose: () => void;
}) {
  const [name, setName] = useState(employee.name);
  const [employeeNo, setEmployeeNo] = useState(employee.pin);
  const [departmentId, setDepartmentId] = useState(
    employee.departmentId || (departments[0]?.id ?? "")
  );
  const [joinedAt, setJoinedAt] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await approvePendingEmployee(employee.id, {
        name,
        employeeNo,
        departmentId,
        joinedAt,
      });
      if (res.success) {
        setFeedback(
          `${id.pendingApproval.approveSuccess} (${res.backfilledDays} hari di-backfill)`
        );
        setTimeout(onClose, 800);
      } else {
        setFeedback(res.error ?? "Gagal");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-6 space-y-4 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approve-modal-title"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
          <h3
            id="approve-modal-title"
            className="text-base font-semibold text-[var(--foreground)]"
          >
            {id.pendingApproval.approve}: PIN {employee.pin}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--muted)] hover:text-[var(--foreground)] p-1"
            aria-label="Tutup"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label
              htmlFor="emp-no"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              Nomor Induk Karyawan (NIK)
            </label>
            <input
              id="emp-no"
              type="text"
              value={employeeNo}
              onChange={(e) => setEmployeeNo(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="emp-name"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              {id.pendingApproval.name}
            </label>
            <input
              id="emp-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            />
          </div>

          <div>
            <label
              htmlFor="emp-dept"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              {id.pendingApproval.department}
            </label>
            <select
              id="emp-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            >
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="emp-joined"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              {id.pendingApproval.joinedAt}
            </label>
            <input
              id="emp-joined"
              type="date"
              value={joinedAt}
              onChange={(e) => setJoinedAt(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            />
          </div>

          {feedback && (
            <p className="text-xs text-[var(--status-emerald)] font-medium" role="status">
              {feedback}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              {id.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--status-emerald)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? id.states.loading : id.pendingApproval.approve}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MergeModal({
  employee,
  activeEmployees,
  onClose,
}: {
  employee: PendingEmployeeItem;
  activeEmployees: ActiveEmployeeItem[];
  onClose: () => void;
}) {
  const [targetId, setTargetId] = useState(activeEmployees[0]?.id ?? "");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!targetId) return;

    startTransition(async () => {
      const res = await mergePendingEmployee(employee.id, targetId);
      if (res.success) {
        setFeedback(
          `${id.pendingApproval.mergeSuccess} (${res.backfilledDays} hari di-backfill)`
        );
        setTimeout(onClose, 800);
      } else {
        setFeedback(res.error ?? "Gagal");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-6 space-y-4 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-modal-title"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
          <h3
            id="merge-modal-title"
            className="text-base font-semibold text-[var(--foreground)]"
          >
            {id.pendingApproval.merge}: PIN {employee.pin}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--muted)] hover:text-[var(--foreground)] p-1"
            aria-label="Tutup"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-[var(--muted)]">
          {id.pendingApproval.mergeHint}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label
              htmlFor="target-emp"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              {id.pendingApproval.targetEmployee}
            </label>
            <select
              id="target-emp"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              required
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            >
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} (PIN: {emp.pin})
                </option>
              ))}
            </select>
          </div>

          {feedback && (
            <p className="text-xs text-[var(--status-emerald)] font-medium" role="status">
              {feedback}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              {id.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={isPending || activeEmployees.length === 0}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? id.states.loading : id.pendingApproval.merge}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PendingList({
  pendingEmployees,
  departments,
  activeEmployees,
}: {
  pendingEmployees: PendingEmployeeItem[];
  departments: DepartmentItem[];
  activeEmployees: ActiveEmployeeItem[];
}) {
  const { canMutate } = useCurrentUser();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [approvingItem, setApprovingItem] = useState<PendingEmployeeItem | null>(null);
  const [mergingItem, setMergingItem] = useState<PendingEmployeeItem | null>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  const allSelected =
    pendingEmployees.length > 0 && selectedIds.length === pendingEmployees.length;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingEmployees.map((e) => e.id));
    }
  }

  function toggleSelect(id: string) {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  }

  function handleIgnore(employee: PendingEmployeeItem) {
    if (!confirm(id.pendingApproval.confirmIgnore)) return;
    startTransition(async () => {
      const res = await ignorePendingEmployee(employee.id);
      if (res.success) {
        setFeedback(id.pendingApproval.ignoreSuccess);
      }
    });
  }

  function handleBulkApprove() {
    if (selectedIds.length === 0) return;
    startTransition(async () => {
      const defaultDept = departments[0]?.id;
      const res = await bulkApprovePendingEmployees(selectedIds, defaultDept);
      if (res.success) {
        setFeedback(`${res.approvedCount} karyawan berhasil disetujui.`);
        setSelectedIds([]);
      }
    });
  }

  if (pendingEmployees.length === 0) {
    return (
      <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
        <svg
          className="mx-auto w-10 h-10 text-[var(--muted)] mb-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <p className="text-sm font-semibold text-[var(--foreground)]">
          {id.pendingApproval.emptyState}
        </p>
        <p className="text-xs text-[var(--muted)] mt-1 max-w-sm mx-auto">
          {id.pendingApproval.emptyHint}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canMutate && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-xs">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-[var(--foreground)]">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              <span>Pilih Semua ({pendingEmployees.length})</span>
            </label>
            {selectedIds.length > 0 && (
              <span className="text-[var(--muted)]">
                {selectedIds.length} dipilih
              </span>
            )}
          </div>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkApprove}
              disabled={isPending}
              className="px-3.5 py-1.5 font-semibold rounded-md bg-[var(--status-emerald)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? id.states.loading : `${id.pendingApproval.bulkApprove} (${selectedIds.length})`}
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className="p-3 rounded-md border border-emerald-300 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs"
          role="status"
        >
          {feedback}
        </div>
      )}

      <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-semibold uppercase text-[10px] tracking-wider">
              <th className="p-3 w-10 text-center">
                <span className="sr-only">Pilih</span>
              </th>
              <th className="p-3">{id.pendingApproval.pin}</th>
              <th className="p-3">{id.pendingApproval.name}</th>
              <th className="p-3 text-right">{id.pendingApproval.storedPunches}</th>
              <th className="p-3 hidden sm:table-cell">{id.pendingApproval.firstSeen}</th>
              <th className="p-3 hidden sm:table-cell">{id.pendingApproval.lastSeen}</th>
              <th className="p-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] text-[var(--foreground)]">
            {pendingEmployees.map((emp) => {
              const isSelected = selectedIds.includes(emp.id);
              return (
                <tr
                  key={emp.id}
                  className={`hover:bg-[var(--background)] transition-colors ${
                    isSelected ? "bg-blue-50/50 dark:bg-blue-950/20" : ""
                  }`}
                >
                  <td className="p-3 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(emp.id)}
                      className="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
                      aria-label={`Pilih ${emp.name}`}
                    />
                  </td>
                  <td className="p-3 font-mono font-semibold tabular-numbers text-[var(--brand)]">
                    {emp.pin}
                  </td>
                  <td className="p-3 font-medium">
                    <div>{emp.name}</div>
                    {emp.departmentName && (
                      <span className="text-[10px] text-[var(--muted)]">
                        {emp.departmentName}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right font-mono font-semibold tabular-numbers">
                    {emp.punchCount}
                  </td>
                  <td className="p-3 text-[var(--muted)] tabular-numbers hidden sm:table-cell">
                    {formatTimestamp(emp.firstSeen)}
                  </td>
                  <td className="p-3 text-[var(--muted)] tabular-numbers hidden sm:table-cell">
                    {formatTimestamp(emp.lastSeen)}
                  </td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    {canMutate ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setApprovingItem(emp)}
                          className="px-2.5 py-1 font-semibold rounded bg-[var(--status-emerald)] text-white hover:opacity-90"
                        >
                          {id.pendingApproval.approve}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMergingItem(emp)}
                          disabled={activeEmployees.length === 0}
                          className="px-2.5 py-1 font-semibold rounded border border-[var(--border)] text-[var(--brand)] hover:bg-[var(--background)] disabled:opacity-40"
                        >
                          {id.pendingApproval.merge}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleIgnore(emp)}
                          className="px-2.5 py-1 font-semibold rounded border border-[var(--border)] text-[var(--status-rose)] hover:bg-[var(--status-rose-bg)]"
                        >
                          {id.pendingApproval.ignore}
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-[var(--muted)]">Hanya Lihat</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {approvingItem && (
        <ApproveModal
          employee={approvingItem}
          departments={departments}
          onClose={() => setApprovingItem(null)}
        />
      )}

      {mergingItem && (
        <MergeModal
          employee={mergingItem}
          activeEmployees={activeEmployees}
          onClose={() => setMergingItem(null)}
        />
      )}
    </div>
  );
}
