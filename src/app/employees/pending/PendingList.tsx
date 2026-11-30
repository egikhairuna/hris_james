"use client";

// Pending Employees Queue View
// Governing Rule: R-02 (no em dashes)
// Accessible modals with focus trap, Escape to close, accessible confirm dialog, and reversible ignore tabs.

import { useState, useTransition, useEffect, useRef } from "react";
import { id } from "@/lib/i18n/id";
import {
  approvePendingEmployee,
  mergePendingEmployee,
  ignorePendingEmployee,
  restorePendingEmployee,
  deleteIgnoredEmployee,
  bulkApprovePendingEmployees,
  BulkApproveInputItem,
  syncUsersFromDevice,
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
  const [jobTitle, setJobTitle] = useState("");
  const [departmentId, setDepartmentId] = useState(
    employee.departmentId || (departments[0]?.id ?? "")
  );
  const [joinedAt, setJoinedAt] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await approvePendingEmployee(employee.id, {
        name,
        employeeNo,
        departmentId,
        jobTitle: jobTitle.trim() || undefined,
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
        ref={modalRef}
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
            className="text-[var(--muted)] hover:text-[var(--foreground)] p-1 rounded"
            aria-label="Tutup dialog"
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
              htmlFor="emp-job"
              className="block text-xs font-medium text-[var(--muted)] mb-1"
            >
              Jabatan / Posisi
            </label>
            <input
              id="emp-job"
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Misal: Head QC, Staff, Graphic Designer"
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            />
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

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Pola Jadwal Kerja
            </label>
            <input
              type="text"
              disabled
              value="Shift 1 (09:00 - 18:00, 540 mnt)"
              className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--muted)] cursor-not-allowed text-xs"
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

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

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
            className="text-[var(--muted)] hover:text-[var(--foreground)] p-1 rounded"
            aria-label="Tutup dialog"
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

function ConfirmIgnoreModal({
  employee,
  onClose,
  onConfirm,
  isPending,
}: {
  employee: PendingEmployeeItem;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
}) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="w-full max-w-sm bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-6 space-y-4 shadow-lg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-ignore-title"
      >
        <h3 id="confirm-ignore-title" className="text-base font-semibold text-[var(--foreground)]">
          Abaikan Karyawan Ini?
        </h3>
        <p className="text-xs text-[var(--muted)]">
          PIN {employee.pin} ({employee.name}) akan dipindahkan ke tab &quot;Diabaikan&quot;. Tindakan ini dapat dipulihkan sewaktu-waktu.
        </p>
        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-3 py-1.5 text-xs font-semibold rounded border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="px-3 py-1.5 text-xs font-semibold rounded bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {isPending ? "Memproses..." : "Ya, Abaikan"}
          </button>
        </div>
      </div>
    </div>
  );
}

function BulkApproveModal({
  selectedEmployees,
  departments,
  onClose,
  onSuccess,
}: {
  selectedEmployees: PendingEmployeeItem[];
  departments: DepartmentItem[];
  onClose: () => void;
  onSuccess: (count: number) => void;
}) {
  const [rows, setRows] = useState(
    selectedEmployees.map((e) => ({
      id: e.id,
      pin: e.pin,
      employeeNo: e.pin,
      name: e.name,
      departmentId: e.departmentId || departments[0]?.id || "",
      joinedAt: new Date().toISOString().split("T")[0],
    }))
  );
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function updateRow(id: string, field: string, value: string) {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const payload: BulkApproveInputItem[] = rows.map((r) => ({
        id: r.id,
        employeeNo: r.employeeNo,
        name: r.name,
        departmentId: r.departmentId,
        joinedAt: r.joinedAt,
      }));

      const res = await bulkApprovePendingEmployees(payload);
      if (res.success) {
        onSuccess(res.approvedCount);
        onClose();
      } else {
        setError(res.error || "Gagal menyetujui massal.");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="w-full max-w-4xl bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-6 space-y-4 shadow-xl max-h-[90vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-modal-title"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
          <h3 id="bulk-modal-title" className="text-base font-semibold text-[var(--foreground)]">
            Persetujuan Massal ({rows.length} Karyawan)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--muted)] hover:text-[var(--foreground)] p-1 rounded"
            aria-label="Tutup dialog"
          >
            ✕
          </button>
        </div>

        <p className="text-xs text-[var(--muted)]">
          Lengkapi Nomor Induk dan Tanggal Bergabung untuk setiap karyawan terpilih sebelum disetujui.
        </p>

        {error && (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs border border-rose-300 dark:border-rose-900">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 space-y-4">
          <div className="flex-1 overflow-auto border border-[var(--border)] rounded">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--card-bg)] border-b border-[var(--border)] sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-semibold text-[var(--foreground)]">PIN</th>
                  <th className="py-2 px-3 font-semibold text-[var(--foreground)]">Nomor Induk (NIK)</th>
                  <th className="py-2 px-3 font-semibold text-[var(--foreground)]">Nama Karyawan</th>
                  <th className="py-2 px-3 font-semibold text-[var(--foreground)]">Departemen</th>
                  <th className="py-2 px-3 font-semibold text-[var(--foreground)]">Tanggal Masuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--background)]">
                    <td className="py-2 px-3 font-mono text-[var(--foreground)]">{row.pin}</td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        required
                        value={row.employeeNo}
                        onChange={(e) => updateRow(row.id, "employeeNo", e.target.value)}
                        className="w-32 px-2 py-1 border border-[var(--border)] rounded bg-[var(--background)] text-[var(--foreground)] font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        required
                        value={row.name}
                        onChange={(e) => updateRow(row.id, "name", e.target.value)}
                        className="w-48 px-2 py-1 border border-[var(--border)] rounded bg-[var(--background)] text-[var(--foreground)]"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <select
                        value={row.departmentId}
                        onChange={(e) => updateRow(row.id, "departmentId", e.target.value)}
                        className="px-2 py-1 border border-[var(--border)] rounded bg-[var(--background)] text-[var(--foreground)]"
                      >
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="date"
                        required
                        value={row.joinedAt}
                        onChange={(e) => updateRow(row.id, "joinedAt", e.target.value)}
                        className="px-2 py-1 border border-[var(--border)] rounded bg-[var(--background)] text-[var(--foreground)]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--status-emerald)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? "Menyetujui..." : `Simpan & Setujui ${rows.length} Karyawan`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PendingList({
  pendingEmployees,
  ignoredEmployees = [],
  departments,
  activeEmployees,
}: {
  pendingEmployees: PendingEmployeeItem[];
  ignoredEmployees?: PendingEmployeeItem[];
  departments: DepartmentItem[];
  activeEmployees: ActiveEmployeeItem[];
}) {
  const { canMutate } = useCurrentUser();
  const [activeTab, setActiveTab] = useState<"PENDING" | "IGNORED">("PENDING");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [approvingItem, setApprovingItem] = useState<PendingEmployeeItem | null>(null);
  const [mergingItem, setMergingItem] = useState<PendingEmployeeItem | null>(null);
  const [confirmingIgnoreItem, setConfirmingIgnoreItem] = useState<PendingEmployeeItem | null>(null);
  const [confirmingDeleteItem, setConfirmingDeleteItem] = useState<PendingEmployeeItem | null>(null);
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  const displayList = activeTab === "PENDING" ? pendingEmployees : ignoredEmployees;
  const allSelected =
    displayList.length > 0 && selectedIds.length === displayList.length;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayList.map((e) => e.id));
    }
  }

  function toggleSelect(id: string) {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  }

  function handleIgnoreConfirm() {
    if (!confirmingIgnoreItem) return;
    startTransition(async () => {
      const res = await ignorePendingEmployee(confirmingIgnoreItem.id);
      if (res.success) {
        setFeedback(id.pendingApproval.ignoreSuccess);
        setConfirmingIgnoreItem(null);
      }
    });
  }

  function handleRestore(employee: PendingEmployeeItem) {
    startTransition(async () => {
      const res = await restorePendingEmployee(employee.id);
      if (res.success) {
        setFeedback(`Karyawan PIN ${employee.pin} berhasil dipulihkan ke antrean persetujuan.`);
      }
    });
  }

  function handleDeleteIgnoredConfirm() {
    if (!confirmingDeleteItem) return;
    const target = confirmingDeleteItem;
    startTransition(async () => {
      const res = await deleteIgnoredEmployee(target.id);
      setConfirmingDeleteItem(null);
      if (res.success) {
        setFeedback(`Pengguna ${target.name} (PIN ${target.pin}) berhasil dihapus permanen.`);
      } else {
        setFeedback(res.error || "Gagal menghapus pengguna.");
      }
    });
  }

  function handleSyncUsers() {
    startTransition(async () => {
      const res = await syncUsersFromDevice();
      setFeedback(res.message);
    });
  }

  const selectedObjects = pendingEmployees.filter((e) => selectedIds.includes(e.id));

  return (
    <div className="space-y-4">
      {/* Tab Navigation and Terminal Sync Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab("PENDING");
              setSelectedIds([]);
            }}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "PENDING"
                ? "border-[var(--brand)] text-[var(--foreground)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Menunggu ACC ({pendingEmployees.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("IGNORED");
              setSelectedIds([]);
            }}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === "IGNORED"
                ? "border-[var(--brand)] text-[var(--foreground)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Diabaikan ({ignoredEmployees.length})
          </button>
        </div>

        {canMutate && (
          <button
            type="button"
            disabled={isPending}
            onClick={handleSyncUsers}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 mb-1 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)]/30 disabled:opacity-50 transition-colors"
          >
            <svg
              className={`w-3.5 h-3.5 text-[var(--muted)] ${isPending ? "animate-spin" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{isPending ? "Menghubungi Mesin..." : "Tarik Pengguna dari Mesin"}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs border border-emerald-300 dark:border-emerald-900"
        >
          {feedback}
        </div>
      )}

      {/* Action Toolbar for PENDING tab */}
      {canMutate && activeTab === "PENDING" && pendingEmployees.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-xs">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-[var(--foreground)]">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
              />
              Pilih Semua ({selectedIds.length}/{pendingEmployees.length})
            </label>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBulkApproveOpen(true)}
                disabled={isPending}
                className="px-3 py-1.5 font-semibold rounded-md bg-[var(--status-emerald)] text-white hover:opacity-90 disabled:opacity-50"
              >
                Setujui Terpilih ({selectedIds.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {displayList.length === 0 ? (
        <div className="p-12 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
          <svg
            className="mx-auto w-12 h-12 text-[var(--muted)] mb-3"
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
            {activeTab === "PENDING"
              ? "Tidak ada karyawan dalam antrean persetujuan."
              : "Tidak ada karyawan yang diabaikan."}
          </p>
          <p className="text-xs text-[var(--muted)] mt-1.5 max-w-md mx-auto leading-relaxed">
            {activeTab === "PENDING"
              ? "Pastikan mesin terhubung dan perangkat sudah disetujui. Data tap atau pendaftaran baru dari mesin akan otomatis muncul di sini."
              : "Karyawan yang diabaikan dari antrean persetujuan akan dicatat di sini dan dapat dipulihkan kapan saja."}
          </p>
        </div>
      ) : (
        /* Table View */
        <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--card-bg)] shadow-sm">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--card-bg)] border-b border-[var(--border)] text-[var(--muted)] uppercase font-semibold">
              <tr>
                {canMutate && activeTab === "PENDING" && (
                  <th scope="col" className="p-3 w-10">
                    <span className="sr-only">Pilih</span>
                  </th>
                )}
                <th scope="col" className="p-3 font-medium">PIN</th>
                <th scope="col" className="p-3 font-medium">{id.pendingApproval.name}</th>
                <th scope="col" className="p-3 font-medium">{id.pendingApproval.department}</th>
                <th scope="col" className="p-3 font-medium text-right">{id.pendingApproval.storedPunches}</th>
                <th scope="col" className="p-3 font-medium">{id.pendingApproval.firstSeen}</th>
                <th scope="col" className="p-3 font-medium">{id.pendingApproval.lastSeen}</th>
                {canMutate && (
                  <th scope="col" className="p-3 font-medium text-right">
                    Tindakan
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {displayList.map((emp) => {
                const isSelected = selectedIds.includes(emp.id);
                return (
                  <tr
                    key={emp.id}
                    className={`hover:bg-[var(--background)] transition-colors ${
                      isSelected ? "bg-[var(--background)] font-medium" : ""
                    }`}
                  >
                    {canMutate && activeTab === "PENDING" && (
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(emp.id)}
                          aria-label={`Pilih ${emp.name} (PIN ${emp.pin})`}
                          className="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
                        />
                      </td>
                    )}
                    <td className="p-3 font-mono font-medium text-[var(--foreground)]">{emp.pin}</td>
                    <td className="p-3 text-[var(--foreground)]">{emp.name}</td>
                    <td className="p-3 text-[var(--muted)]">{emp.departmentName || "-"}</td>
                    <td className="p-3 text-right font-mono text-[var(--foreground)]">{emp.punchCount}</td>
                    <td className="p-3 text-[var(--muted)] font-mono">{formatTimestamp(emp.firstSeen)}</td>
                    <td className="p-3 text-[var(--muted)] font-mono">{formatTimestamp(emp.lastSeen)}</td>
                    {canMutate && (
                      <td className="p-3 text-right">
                        {activeTab === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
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
                              className="px-2.5 py-1 font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--background)]"
                            >
                              {id.pendingApproval.merge}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingIgnoreItem(emp)}
                              className="px-2.5 py-1 font-semibold rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              {id.pendingApproval.ignore}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleRestore(emp)}
                              className="px-3 py-1 font-semibold rounded bg-[var(--brand)] text-white hover:opacity-90 disabled:opacity-50"
                            >
                              Pulihkan
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setConfirmingDeleteItem(emp)}
                              className="px-2.5 py-1 font-semibold rounded border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                            >
                              Hapus Permanen
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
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

      {confirmingIgnoreItem && (
        <ConfirmIgnoreModal
          employee={confirmingIgnoreItem}
          onClose={() => setConfirmingIgnoreItem(null)}
          onConfirm={handleIgnoreConfirm}
          isPending={isPending}
        />
      )}

      {confirmingDeleteItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-ignored-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md bg-[var(--card-bg)] border border-rose-300 dark:border-rose-900 rounded-md p-6 space-y-4 shadow-lg text-xs">
            <h3 id="delete-ignored-title" className="text-base font-bold text-rose-700 dark:text-rose-400">
              Hapus Pengguna Secara Permanen?
            </h3>
            <p className="text-[var(--muted)] leading-relaxed">
              Pengguna <strong className="text-[var(--foreground)]">{confirmingDeleteItem.name}</strong> (PIN:{" "}
              <span className="font-mono">{confirmingDeleteItem.pin}</span>) akan dihapus permanen dari daftar Diabaikan dan tidak dapat dikembalikan.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmingDeleteItem(null)}
                className="px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleDeleteIgnoredConfirm}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isPending ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {bulkApproveOpen && (
        <BulkApproveModal
          selectedEmployees={selectedObjects}
          departments={departments}
          onClose={() => setBulkApproveOpen(false)}
          onSuccess={(count) => {
            setFeedback(`${count} karyawan berhasil disetujui.`);
            setSelectedIds([]);
          }}
        />
      )}
    </div>
  );
}
