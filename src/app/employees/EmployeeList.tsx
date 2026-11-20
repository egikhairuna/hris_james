"use client";

// Employee Directory Client Component
// Search, department filter, status filter, and pagination with full accessibility.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { id } from "@/lib/i18n/id";
import { EmployeesDataResult, getEmployeesData } from "./actions";

interface EmployeeListProps {
  initialData: EmployeesDataResult;
}

export function EmployeeList({ initialData }: EmployeeListProps) {
  const [data, setData] = useState<EmployeesDataResult>(initialData);
  const [search, setSearch] = useState("");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [isPending, startTransition] = useTransition();

  const router = useRouter();

  const handleFilterChange = (params: {
    search?: string;
    departmentId?: string;
    status?: string;
    page?: number;
  }) => {
    const nextSearch = params.search !== undefined ? params.search : search;
    const nextDept = params.departmentId !== undefined ? params.departmentId : selectedDept;
    const nextStatus = params.status !== undefined ? params.status : selectedStatus;
    const nextPage = params.page !== undefined ? params.page : 1;

    setSearch(nextSearch);
    setSelectedDept(nextDept);
    setSelectedStatus(nextStatus);

    startTransition(async () => {
      const result = await getEmployeesData({
        search: nextSearch,
        departmentId: nextDept,
        status: nextStatus,
        page: nextPage,
        pageSize: data.pageSize,
      });
      setData(result);
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Aktif
          </span>
        );
      case "PENDING":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Menunggu ACC
          </span>
        );
      case "INACTIVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
            Nonaktif
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Operational Action */}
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
          <Link
            href="/employees/pending"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            <span>{id.nav.pendingApproval}</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Search Box */}
          <div>
            <label htmlFor="emp-search" className="sr-only">
              {id.employees.searchPlaceholder}
            </label>
            <input
              id="emp-search"
              type="text"
              placeholder={id.employees.searchPlaceholder}
              value={search}
              onChange={(e) => handleFilterChange({ search: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] placeholder-[var(--muted)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            />
          </div>

          {/* Department Filter */}
          <div>
            <label htmlFor="dept-filter" className="sr-only">
              {id.employees.allDepartments}
            </label>
            <select
              id="dept-filter"
              value={selectedDept}
              onChange={(e) => handleFilterChange({ departmentId: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            >
              <option value="ALL">{id.employees.allDepartments}</option>
              {data.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label htmlFor="status-filter" className="sr-only">
              {id.employees.allStatuses}
            </label>
            <select
              id="status-filter"
              value={selectedStatus}
              onChange={(e) => handleFilterChange({ status: e.target.value, page: 1 })}
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:ring-2 focus:ring-[var(--brand)] focus:outline-none"
            >
              <option value="ALL">{id.employees.allStatuses}</option>
              <option value="ACTIVE">Aktif</option>
              <option value="PENDING">Menunggu ACC</option>
              <option value="INACTIVE">Nonaktif</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--muted)] pt-1">
          <span>
            Total: <strong className="text-[var(--foreground)] font-semibold">{data.total}</strong> pegawai
          </span>
          {isPending && <span className="text-[var(--brand)] font-medium">Memuat data...</span>}
        </div>
      </div>

      {/* Employee List Table */}
      <section
        aria-label="Tabel Karyawan"
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        {data.employees.length === 0 ? (
          <div className="py-16 px-4 text-center">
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
              {id.employees.noEmployees}
            </h3>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
              {id.employees.noEmployeesHint}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-4 py-3">
                    {id.employees.pin}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {id.employees.name}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {id.employees.department}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {id.employees.status}
                  </th>
                  <th scope="col" className="px-4 py-3 text-center">
                    {id.employees.punchCount}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    {id.employees.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[var(--border)]/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-[var(--foreground)]">
                      {emp.pin}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                      <Link
                        href={`/employees/${emp.id}`}
                        className="hover:underline focus-visible:outline-2"
                      >
                        {emp.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">{emp.departmentName}</td>
                    <td className="px-4 py-3">{getStatusBadge(emp.status)}</td>
                    <td className="px-4 py-3 text-center font-mono text-[var(--foreground)]">
                      {emp.punchCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/employees/${emp.id}`}
                        className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
                      >
                        {id.employees.viewDetail}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {data.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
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
      </section>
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
        <div className="h-10 w-32 bg-[var(--border)] rounded" />
      </div>

      <div className="h-20 bg-[var(--border)] rounded-md" />
      <div className="h-64 bg-[var(--border)] rounded-md" />
    </div>
  );
}
