"use client";

// Employee Directory Client Component with Card Grid and Dense List Views
// Features URL-driven filters, localStorage view memory, photo avatars, today's attendance chips,
// tenure display, responsive breakpoints, loading skeletons, explicit empty/error states, and edit modal.
// Governing Rule: R-02 (no em dashes)

import { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import {
  EmployeesDataResult,
  EmployeeListItem,
  getEmployeesData,
  archiveEmployee,
  restoreEmployeeToActive,
  deleteEmployeePermanently,
  createManualEmployee,
} from "./actions";
import { EmployeeAvatar } from "@/components/EmployeeAvatar";
import { EmployeeEditModal } from "@/components/EmployeeEditModal";
import { useCurrentUser } from "@/lib/auth-client";

interface EmployeeListProps {
  initialData: EmployeesDataResult;
  initialView?: "grid" | "list";
  initialQuery?: {
    q?: string;
    dept?: string;
    status?: string;
    tab?: "active" | "archived";
    page?: number;
  };
}

export function EmployeeList({
  initialData,
  initialView = "list",
  initialQuery,
}: EmployeeListProps) {
  const { canMutate } = useCurrentUser();
  const [data, setData] = useState<EmployeesDataResult>(initialData);
  const [view, setView] = useState<"grid" | "list">(() => {
    if (typeof window !== "undefined" && !initialQuery?.q && !initialQuery?.dept && initialView === "list") {
      try {
        const savedView = localStorage.getItem("absensi_employees_view");
        if (savedView === "list" || savedView === "grid") {
          return savedView;
        }
      } catch {
        // Ignore localStorage access failures
      }
    }
    return initialView;
  });
  const [activeTab, setActiveTab] = useState<"active" | "archived">(
    initialQuery?.tab === "archived" ? "archived" : "active"
  );
  const [search, setSearch] = useState(initialQuery?.q || "");
  const [selectedDept, setSelectedDept] = useState(initialQuery?.dept || "ALL");
  const [selectedStatus, setSelectedStatus] = useState(initialQuery?.status || "ALL");
  const [currentPage, setCurrentPage] = useState(initialQuery?.page || 1);

  const [isPending, startTransition] = useTransition();
  const [editEmployee, setEditEmployee] = useState<EmployeeListItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<EmployeeListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeListItem | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Manual employee creation modal (e.g. Founders / attendance-exempt)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addNik, setAddNik] = useState("");
  const [addJobTitle, setAddJobTitle] = useState("");
  const [addBankAccount, setAddBankAccount] = useState("");
  const [addDeptId, setAddDeptId] = useState(initialData.departments[0]?.id || "");
  const [addJoinedAt, setAddJoinedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [addExempt, setAddExempt] = useState(true);
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const handleCreateManualEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!addName.trim() || !addNik.trim()) {
      setAddError("Nama lengkap dan Nomor Induk (NIK) wajib diisi.");
      return;
    }
    setAddLoading(true);
    try {
      const res = await createManualEmployee({
        name: addName.trim(),
        employeeNo: addNik.trim(),
        jobTitle: addJobTitle.trim() || null,
        bankAccount: addBankAccount.trim() || null,
        departmentId: addDeptId,
        joinedAt: addJoinedAt,
        isAttendanceExempt: addExempt,
      });
      if (!res.success) {
        setAddError(res.error || "Gagal menambahkan karyawan.");
        return;
      }
      setIsAddOpen(false);
      setAddName("");
      setAddNik("");
      setAddJobTitle("");
      setAddBankAccount("");
      setAddExempt(true);
      setActionFeedback({
        type: "success",
        text: `Karyawan ${addName.trim()} berhasil ditambahkan${addExempt ? " (Bebas Absensi)" : ""}.`,
      });
      startTransition(async () => {
        const refreshed = await getEmployeesData({
          search,
          departmentId: selectedDept,
          status: selectedStatus,
          tab: activeTab,
          page: 1,
          pageSize: data.pageSize,
        });
        setData(refreshed);
      });
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setAddLoading(false);
    }
  };

  const router = useRouter();

  const updateView = (nextView: "grid" | "list") => {
    setView(nextView);
    try {
      localStorage.setItem("absensi_employees_view", nextView);
    } catch {
      // Ignore localStorage access failures
    }
    syncUrl({ nextView });
  };

  const syncUrl = (params?: {
    nextSearch?: string;
    nextDept?: string;
    nextStatus?: string;
    nextTab?: "active" | "archived";
    nextPage?: number;
    nextView?: "grid" | "list";
  }) => {
    const qVal = params?.nextSearch !== undefined ? params.nextSearch : search;
    const deptVal = params?.nextDept !== undefined ? params.nextDept : selectedDept;
    const statusVal = params?.nextStatus !== undefined ? params.nextStatus : selectedStatus;
    const tabVal = params?.nextTab !== undefined ? params.nextTab : activeTab;
    const pageVal = params?.nextPage !== undefined ? params.nextPage : currentPage;
    const viewVal = params?.nextView !== undefined ? params.nextView : view;

    const urlParams = new URLSearchParams();
    if (tabVal === "archived") urlParams.set("tab", "archived");
    if (viewVal && viewVal !== "grid") urlParams.set("view", viewVal);
    if (qVal && qVal.trim()) urlParams.set("q", qVal.trim());
    if (deptVal && deptVal !== "ALL") urlParams.set("dept", deptVal);
    if (tabVal === "active" && statusVal && statusVal !== "ALL") urlParams.set("status", statusVal);
    if (pageVal && pageVal > 1) urlParams.set("page", pageVal.toString());

    const queryString = urlParams.toString();
    const targetUrl = `/employees${queryString ? `?${queryString}` : ""}`;
    router.replace(targetUrl, { scroll: false });
  };

  const handleFilterChange = (params: {
    search?: string;
    departmentId?: string;
    status?: string;
    tab?: "active" | "archived";
    page?: number;
  }) => {
    const nextSearch = params.search !== undefined ? params.search : search;
    const nextDept = params.departmentId !== undefined ? params.departmentId : selectedDept;
    const nextStatus = params.status !== undefined ? params.status : selectedStatus;
    const nextTab = params.tab !== undefined ? params.tab : activeTab;
    const nextPage = params.page !== undefined ? params.page : 1;

    setSearch(nextSearch);
    setSelectedDept(nextDept);
    setSelectedStatus(nextStatus);
    setActiveTab(nextTab);
    setCurrentPage(nextPage);

    syncUrl({ nextSearch, nextDept, nextStatus, nextTab, nextPage });

    startTransition(async () => {
      const result = await getEmployeesData({
        search: nextSearch,
        departmentId: nextDept,
        status: nextStatus,
        tab: nextTab,
        page: nextPage,
        pageSize: data.pageSize,
      });
      setData(result);
    });
  };

  const handleResetFilters = () => {
    handleFilterChange({ search: "", departmentId: "ALL", status: "ALL", page: 1 });
  };

  const handleRefresh = () => {
    startTransition(async () => {
      const result = await getEmployeesData({
        search,
        departmentId: selectedDept,
        status: selectedStatus,
        tab: activeTab,
        page: currentPage,
        pageSize: data.pageSize,
      });
      setData(result);
    });
  };

  const handleConfirmArchive = () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    startTransition(async () => {
      const res = await archiveEmployee(target.id);
      setArchiveTarget(null);
      if (res.success) {
        setActionFeedback({
          type: "success",
          text: `${target.name} berhasil dipindahkan ke Arsip (Mantan Pegawai).`,
        });
        const refreshed = await getEmployeesData({
          search,
          departmentId: selectedDept,
          status: selectedStatus,
          tab: activeTab,
          page: currentPage,
          pageSize: data.pageSize,
        });
        setData(refreshed);
      } else {
        setActionFeedback({ type: "error", text: res.error || "Gagal mengarsipkan karyawan." });
      }
    });
  };

  const handleRestoreActive = (emp: EmployeeListItem) => {
    startTransition(async () => {
      const res = await restoreEmployeeToActive(emp.id);
      if (res.success) {
        setActionFeedback({
          type: "success",
          text: `${emp.name} berhasil diaktifkan kembali ke Pegawai Aktif.`,
        });
        const refreshed = await getEmployeesData({
          search,
          departmentId: selectedDept,
          status: selectedStatus,
          tab: activeTab,
          page: currentPage,
          pageSize: data.pageSize,
        });
        setData(refreshed);
      } else {
        setActionFeedback({ type: "error", text: res.error || "Gagal mengaktifkan kembali karyawan." });
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteEmployeePermanently(target.id);
      setDeleteTarget(null);
      if (res.success) {
        setActionFeedback({
          type: "success",
          text: `Data ${target.name} berhasil dihapus permanen.`,
        });
        const refreshed = await getEmployeesData({
          search,
          departmentId: selectedDept,
          status: selectedStatus,
          tab: activeTab,
          page: currentPage,
          pageSize: data.pageSize,
        });
        setData(refreshed);
      } else {
        setActionFeedback({ type: "error", text: res.error || "Gagal menghapus karyawan." });
      }
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Aktif
          </span>
        );
      case "PENDING":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Menunggu ACC
          </span>
        );
      case "INACTIVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
            Resign / Arsip
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  const renderAttendanceChip = (chip: EmployeeListItem["todayAttendance"]) => {
    let colorClasses = "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700";

    if (chip.tone === "emerald") {
      colorClasses = "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900";
    } else if (chip.tone === "amber") {
      colorClasses = "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900";
    } else if (chip.tone === "rose") {
      colorClasses = "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900";
    } else if (chip.tone === "blue") {
      colorClasses = "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900";
    }

    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${colorClasses}`}
      >
        {chip.label}
      </span>
    );
  };

  const isFiltered = search.trim() !== "" || selectedDept !== "ALL" || selectedStatus !== "ALL";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            {id.employees.pageTitle}
          </h1>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            {id.employees.pageSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Toggle: Grid | List */}
          <div
            role="group"
            aria-label="Pilihan Tampilan"
            className="flex items-center rounded-md border border-[var(--border)] p-0.5 bg-[var(--card-bg)]"
          >
            <button
              type="button"
              onClick={() => updateView("grid")}
              aria-pressed={view === "grid"}
              title="Tampilan Kartu (Grid)"
              className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors focus-visible:outline-2 ${
                view === "grid"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
              <span className="hidden sm:inline">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => updateView("list")}
              aria-pressed={view === "list"}
              title="Tampilan Tabel (List)"
              className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors focus-visible:outline-2 ${
                view === "list"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              <span className="hidden sm:inline">Tabel</span>
            </button>
          </div>

          {canMutate && (
            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setAddDeptId(data.departments[0]?.id || "");
                setIsAddOpen(true);
              }}
              className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
            >
              + Tambah Karyawan
            </button>
          )}

          <Link
            href="/employees/pending"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            <span>{id.nav.pendingApproval}</span>
          </Link>
        </div>
      </div>

      {/* Directory Tabs: Pegawai Aktif vs Mantan Pegawai (Arsip) */}
      <div className="flex items-center gap-2 border-b border-[var(--border)]">
        <button
          type="button"
          onClick={() => {
            setActionFeedback(null);
            handleFilterChange({ tab: "active", status: "ALL", page: 1 });
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === "active"
              ? "border-[var(--brand)] text-[var(--foreground)]"
              : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
          }`}
        >
          Pegawai Aktif ({data.activeCount})
        </button>
        <button
          type="button"
          onClick={() => {
            setActionFeedback(null);
            handleFilterChange({ tab: "archived", status: "ALL", page: 1 });
          }}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === "archived"
              ? "border-rose-500 text-[var(--foreground)]"
              : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
          }`}
        >
          Mantan Pegawai / Arsip ({data.archivedCount})
        </button>
      </div>

      {actionFeedback && (
        <div
          role="status"
          className={`p-3 rounded-md border text-xs font-medium flex items-center justify-between ${
            actionFeedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-200"
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100 font-bold ml-2"
            aria-label="Tutup notifikasi"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3">
        <div className={`grid grid-cols-1 ${activeTab === "active" ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3`}>
          <div>
            <label htmlFor="emp-search" className="sr-only">
              {id.employees.searchPlaceholder}
            </label>
            <input
              id="emp-search"
              type="text"
              placeholder="Cari nama, nomor induk, atau PIN..."
              value={search}
              onChange={(e) => handleFilterChange({ search: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] placeholder-[var(--muted)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-hidden"
            />
          </div>

          <div>
            <label htmlFor="dept-filter" className="sr-only">
              {id.employees.allDepartments}
            </label>
            <select
              id="dept-filter"
              value={selectedDept}
              onChange={(e) => handleFilterChange({ departmentId: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-hidden"
            >
              <option value="ALL">{id.employees.allDepartments}</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {activeTab === "active" && (
            <div>
              <label htmlFor="status-filter" className="sr-only">
                {id.employees.allStatuses}
              </label>
              <select
                id="status-filter"
                value={selectedStatus}
                onChange={(e) => handleFilterChange({ status: e.target.value, page: 1 })}
                className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-hidden"
              >
                <option value="ALL">Pegawai Aktif</option>
                <option value="ACTIVE">Aktif</option>
                <option value="PENDING">Menunggu ACC</option>
              </select>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
          <div className="flex items-center gap-3">
            <span>
              Total: <strong className="text-[var(--foreground)] font-semibold">{data.total}</strong> pegawai
            </span>
            {isFiltered && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-[var(--brand)] hover:underline font-semibold"
              >
                Reset Filter
              </button>
            )}
          </div>
          {isPending && <span className="text-[var(--brand)] font-medium">Memuat data...</span>}
        </div>
      </div>

      {/* Main Content: Error / Empty / Grid / List */}
      {data.error ? (
        <div className="p-8 text-center border border-rose-200 dark:border-rose-900 rounded-md bg-rose-50 dark:bg-rose-950/40">
          <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
            {data.error}
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            className="mt-3 min-h-[40px] px-4 py-2 text-xs font-semibold rounded bg-rose-600 text-white hover:bg-rose-700 transition-colors focus-visible:outline-2"
          >
            Coba Lagi
          </button>
        </div>
      ) : data.employees.length === 0 ? (
        <section
          aria-label="Karyawan Kosong"
          className="py-16 px-4 text-center rounded-md border border-[var(--border)] bg-[var(--card-bg)]"
        >
          <div
            className="w-12 h-12 rounded-full bg-[var(--border)] text-[var(--muted)] mx-auto flex items-center justify-center"
            aria-hidden="true"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
          </div>
          <h3 className="text-sm font-semibold text-[var(--foreground)] mt-3">
            {isFiltered
              ? "Tidak Ada Hasil Pencarian"
              : activeTab === "archived"
              ? "Belum Ada Mantan Pegawai di Arsip"
              : id.employees.noEmployees}
          </h3>
          <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
            {isFiltered
              ? "Tidak ada karyawan yang cocok dengan kriteria filter saat ini."
              : activeTab === "archived"
              ? "Karyawan yang sudah resign atau diarsipkan dari daftar Pegawai Aktif akan tersimpan di sini."
              : "Pastikan mesin terhubung dan perangkat sudah disetujui untuk mendaftarkan karyawan baru."}
          </p>
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex min-h-[40px] px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
            >
              Reset Filter Pencarian
            </button>
          )}
        </section>
      ) : view === "grid" ? (
        /* CARD (GRID) VIEW - Modern ID Badge Layout */
        <section
          aria-label="Katalog Kartu Karyawan"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5"
        >
          {data.employees.map((emp) => (
            <div
              key={emp.id}
              className="relative group rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] hover:border-[var(--brand)] shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col"
            >
              {/* ID Badge Lanyard Slot Hole at Top Center */}
              <div
                aria-hidden="true"
                className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 w-8 h-2 rounded-full bg-slate-300/80 dark:bg-slate-700/80 border border-slate-400/50 shadow-inner pointer-events-none"
              />

              {/* Floating Status & Attendance Badges (Top-Left) */}
              <div className="absolute top-3 left-3 z-20 flex flex-col gap-1 items-start pointer-events-none">
                <span className="shadow-xs backdrop-blur-xs">{getStatusBadge(emp.status)}</span>
                {activeTab === "archived" ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700 shadow-xs backdrop-blur-xs">
                    Keluar {emp.leftAt ? emp.leftAt.slice(0, 10) : "-"}
                  </span>
                ) : (
                  <span className="shadow-xs backdrop-blur-xs">{renderAttendanceChip(emp.todayAttendance)}</span>
                )}
              </div>

              {/* Action Buttons for Admin / HR (Top-Right) */}
              {canMutate && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setEditEmployee(emp);
                    }}
                    title={`Ubah data ${emp.name}`}
                    aria-label={`Ubah data ${emp.name}`}
                    className="p-2 rounded-full bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs text-[var(--foreground)] hover:bg-white dark:hover:bg-slate-900 shadow-sm focus-visible:outline-2"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                  {activeTab === "active" && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setArchiveTarget(emp);
                      }}
                      title={`Arsipkan (Resign) ${emp.name}`}
                      aria-label={`Arsipkan (Resign) ${emp.name}`}
                      className="p-2 rounded-full bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950 shadow-sm focus-visible:outline-2"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                      </svg>
                    </button>
                  )}
                </div>
              )}

              <Link
                href={`/employees/${emp.id}`}
                className="flex flex-col flex-1 focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
              >
                {/* Large 4:5 Portrait Photo */}
                <div className="relative w-full aspect-[4/5] overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <EmployeeAvatar
                    employeeId={emp.id}
                    name={emp.name}
                    photoPath={emp.photoPath}
                    photoUpdatedAt={emp.photoUpdatedAt}
                    size="card"
                  />
                </div>

                {/* Bottom ID Badge Panel with Curved Shoulder Notch */}
                <div className="relative -mt-6 z-10 flex flex-col flex-1">
                  <svg
                    viewBox="0 0 320 28"
                    fill="currentColor"
                    className="w-full h-7 text-[var(--card-bg)] block shrink-0"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M0,0 L180,0 C210,0 220,24 250,24 L320,24 L320,28 L0,28 Z" />
                  </svg>

                  <div className="bg-[var(--card-bg)] px-4 pb-4 -mt-[1px] flex flex-col flex-1 justify-between">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] leading-tight tracking-tight group-hover:text-[var(--brand)] transition-colors line-clamp-2">
                        {emp.name}
                      </h3>
                      <div className="text-[11px] text-[var(--muted)] mt-1 truncate">
                        {emp.departmentName}
                      </div>
                    </div>

                    <div className="mt-3.5 pt-2.5 border-t border-[var(--border)]/70 flex items-center justify-between gap-2 text-xs">
                      <div className="text-xs font-semibold text-[var(--foreground)] truncate">
                        {emp.jobTitle || emp.departmentName}
                      </div>
                      <div className="text-xs font-mono font-medium text-[var(--muted)] shrink-0">
                        ID #{emp.employeeNo || emp.pin}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>

              {activeTab === "archived" && canMutate && (
                <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--background)]/50 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleRestoreActive(emp)}
                    className="flex-1 min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors disabled:opacity-50"
                  >
                    Aktifkan Lagi
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setDeleteTarget(emp)}
                    className="flex-1 min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950 transition-colors disabled:opacity-50"
                  >
                    Hapus Permanen
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      ) : (
        /* LIST (TABLE) VIEW */
        <section
          aria-label="Tabel Daftar Karyawan"
          className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-3 py-2.5 w-12 text-center">
                    Foto
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-mono">
                    Nomor Induk
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Nama
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Departemen
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Bergabung (Masa Kerja)
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Hari Ini
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[var(--border)]/30 transition-colors">
                    <td className="px-3 py-2 text-center">
                      <EmployeeAvatar
                        employeeId={emp.id}
                        name={emp.name}
                        photoPath={emp.photoPath}
                        photoUpdatedAt={emp.photoUpdatedAt}
                        size="sm"
                      />
                    </td>
                    <td className="px-3 py-2 font-mono font-medium text-[var(--foreground)]">
                      {emp.employeeNo || emp.pin}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[var(--foreground)]">
                      <Link
                        href={`/employees/${emp.id}`}
                        className="hover:underline focus-visible:outline-2"
                      >
                        {emp.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-[var(--foreground)] font-medium">{emp.departmentName}</div>
                      {emp.jobTitle && (
                        <div className="text-[11px] text-[var(--muted)]">{emp.jobTitle}</div>
                      )}
                    </td>
                    <td className="px-3 py-2">{getStatusBadge(emp.status)}</td>
                    <td className="px-3 py-2 text-[var(--muted)]">
                      {emp.joinedAt ? emp.joinedAt.slice(0, 10) : "-"}
                      <span className="ml-1 text-[var(--foreground)] font-medium">({emp.tenureFormatted})</span>
                    </td>
                    <td className="px-3 py-2">
                      {activeTab === "archived" ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Keluar {emp.leftAt ? emp.leftAt.slice(0, 10) : "-"}
                        </span>
                      ) : (
                        renderAttendanceChip(emp.todayAttendance)
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {activeTab === "archived" ? (
                          <>
                            {canMutate && (
                              <>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => handleRestoreActive(emp)}
                                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                                >
                                  Aktifkan
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => setDeleteTarget(emp)}
                                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors focus-visible:outline-2"
                                >
                                  Hapus
                                </button>
                              </>
                            )}
                            <Link
                              href={`/employees/${emp.id}`}
                              className="inline-flex items-center justify-center min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
                            >
                              Detail
                            </Link>
                          </>
                        ) : (
                          <>
                            {canMutate && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditEmployee(emp)}
                                  title={`Ubah data ${emp.name}`}
                                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => setArchiveTarget(emp)}
                                  title={`Arsipkan (Resign) ${emp.name}`}
                                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors focus-visible:outline-2"
                                >
                                  Arsipkan
                                </button>
                              </>
                            )}
                            <Link
                              href={`/employees/${emp.id}`}
                              className="inline-flex items-center justify-center min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
                            >
                              Detail
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Pagination Controls */}
      {data.totalPages > 1 && (
        <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] flex items-center justify-between text-xs">
          <span className="text-[var(--muted)]">
            Halaman <strong className="text-[var(--foreground)]">{data.page}</strong> dari{" "}
            <strong className="text-[var(--foreground)]">{data.totalPages}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleFilterChange({ page: data.page - 1 })}
              disabled={data.page <= 1 || isPending}
              className="min-h-[36px] px-3 py-1 rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] disabled:opacity-40 transition-colors focus-visible:outline-2"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange({ page: data.page + 1 })}
              disabled={data.page >= data.totalPages || isPending}
              className="min-h-[36px] px-3 py-1 rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] disabled:opacity-40 transition-colors focus-visible:outline-2"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      )}

      {/* Edit Profile & Photo Modal */}
      {editEmployee && (
        <EmployeeEditModal
          isOpen={!!editEmployee}
          onClose={() => setEditEmployee(null)}
          onSuccess={() => {
            setEditEmployee(null);
            handleRefresh();
          }}
          employee={{
            id: editEmployee.id,
            pin: editEmployee.pin,
            employeeNo: editEmployee.employeeNo,
            photoPath: editEmployee.photoPath,
            photoUpdatedAt: editEmployee.photoUpdatedAt,
            name: editEmployee.name,
            jobTitle: editEmployee.jobTitle,
            bankAccount: editEmployee.bankAccount,
            departmentId: editEmployee.departmentId,
            departmentName: editEmployee.departmentName,
            status: editEmployee.status,
            joinedAt: editEmployee.joinedAt,
          }}
          departments={data.departments}
        />
      )}
      {/* Confirm Archive (Resign) Modal */}
      {archiveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-emp-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <h3 id="archive-emp-title" className="text-base font-bold text-[var(--foreground)]">
              Arsipkan Karyawan (Resign)?
            </h3>
            <p className="text-[var(--muted)] leading-relaxed">
              <strong className="text-[var(--foreground)]">{archiveTarget.name}</strong> (NIK:{" "}
              <span className="font-mono">{archiveTarget.employeeNo || archiveTarget.pin}</span>) akan dipindahkan ke tab{" "}
              <strong className="text-[var(--foreground)]">Mantan Pegawai / Arsip</strong> dan tidak lagi muncul di daftar aktif, absensi harian, maupun payroll. Riwayat lama tetap aman dan dapat diaktifkan kembali kapan saja.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setArchiveTarget(null)}
                className="min-h-[38px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmArchive}
                className="min-h-[38px] px-4 py-2 rounded-md bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {isPending ? "Memproses..." : "Ya, Pindahkan ke Arsip"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Permanent Delete Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-emp-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 bg-[var(--card-bg)] border border-rose-300 dark:border-rose-900 rounded-lg shadow-xl space-y-4 text-xs">
            <h3 id="delete-emp-title" className="text-base font-bold text-rose-700 dark:text-rose-400">
              Hapus Permanen Karyawan?
            </h3>
            <p className="text-[var(--muted)] leading-relaxed">
              Tindakan ini tidak dapat dibatalkan. Data profil{" "}
              <strong className="text-[var(--foreground)]">{deleteTarget.name}</strong> (NIK:{" "}
              <span className="font-mono">{deleteTarget.employeeNo || deleteTarget.pin}</span>), foto, jadwal, rekap kehadiran, dan riwayat payroll miliknya akan dihapus total dari database.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[38px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmDelete}
                className="min-h-[38px] px-4 py-2 rounded-md bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {isPending ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Employee Modal (Founder / Non-Fingerprint) */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-emp-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-lg p-6 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs my-8">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 id="add-emp-title" className="text-base font-bold text-[var(--foreground)]">
                  Tambah Karyawan Manual
                </h2>
                <p className="text-[var(--muted)] mt-0.5">
                  Untuk Founder, Manajemen, atau pegawai yang tidak terdaftar di mesin fingerprint.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                aria-label="Tutup dialog"
                className="min-w-[36px] min-h-[36px] rounded text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ✕
              </button>
            </div>

            {addError && (
              <div
                role="alert"
                className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 font-medium"
              >
                {addError}
              </div>
            )}

            <form onSubmit={handleCreateManualEmployee} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="add-name" className="block font-semibold text-[var(--foreground)] mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    id="add-name"
                    type="text"
                    required
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="Contoh: M Akbar Rafsanjani"
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="add-nik" className="block font-semibold text-[var(--foreground)] mb-1">
                    Nomor Induk (NIK) *
                  </label>
                  <input
                    id="add-nik"
                    type="text"
                    required
                    value={addNik}
                    onChange={(e) => setAddNik(e.target.value)}
                    placeholder="Contoh: 17.10.0001"
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="add-dept" className="block font-semibold text-[var(--foreground)] mb-1">
                    Departemen
                  </label>
                  <select
                    id="add-dept"
                    value={addDeptId}
                    onChange={(e) => setAddDeptId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  >
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="add-job" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jabatan / Posisi
                  </label>
                  <input
                    id="add-job"
                    type="text"
                    value={addJobTitle}
                    onChange={(e) => setAddJobTitle(e.target.value)}
                    placeholder="Contoh: Founder, Co-Founder"
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="add-bank" className="block font-semibold text-[var(--foreground)] mb-1">
                    Bank & No. Rekening
                  </label>
                  <input
                    id="add-bank"
                    type="text"
                    value={addBankAccount}
                    onChange={(e) => setAddBankAccount(e.target.value)}
                    placeholder="Contoh: BRI 702101000672501"
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="add-joined" className="block font-semibold text-[var(--foreground)] mb-1">
                    Tanggal Bergabung
                  </label>
                  <input
                    id="add-joined"
                    type="date"
                    value={addJoinedAt}
                    onChange={(e) => setAddJoinedAt(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-md border border-[var(--border)] bg-[var(--background)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={addExempt}
                  onChange={(e) => setAddExempt(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[var(--border)] accent-[var(--brand)] shrink-0"
                />
                <div>
                  <span className="font-semibold text-[var(--foreground)] block">
                    Bebas Absensi (Founder / Manajemen)
                  </span>
                  <span className="text-[11px] text-[var(--muted)] block mt-0.5">
                    Tidak wajib tap fingerprint, tidak dihitung mangkir di dashboard/payroll, dan di slip WA poin kehadiran otomatis tampil strip (-).
                  </span>
                </div>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  disabled={addLoading}
                  onClick={() => setIsAddOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="min-h-[40px] px-5 py-2 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {addLoading ? "Menyimpan..." : "Simpan Karyawan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function EmployeeListSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="h-6 w-44 bg-[var(--border)] rounded" />
          <div className="h-4 w-72 bg-[var(--border)] rounded mt-1.5" />
        </div>
        <div className="h-10 w-44 bg-[var(--border)] rounded" />
      </div>

      <div className="h-24 bg-[var(--border)] rounded-md" />

      {/* Grid skeletons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden flex flex-col">
            <div className="w-full aspect-[4/5] bg-[var(--border)]" />
            <div className="p-4 space-y-2.5">
              <div className="h-5 w-3/4 bg-[var(--border)] rounded" />
              <div className="h-3.5 w-1/2 bg-[var(--border)] rounded" />
              <div className="h-4 w-full bg-[var(--border)] rounded pt-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
