"use client";

import { useState, useTransition, useRef } from "react";
import { id } from "@/lib/i18n/id";
import {
  type SystemSettingsState,
  type UserItem,
  type DepartmentItem,
  type AuditItem,
  type HolidayItem,
  updateSystemSettings,
  createUserAccount,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  createHoliday,
  deleteHoliday,
} from "./actions";

interface SettingsViewProps {
  initialSettings: SystemSettingsState;
  initialUsers: UserItem[];
  initialDepartments?: DepartmentItem[];
  initialAuditLogs: AuditItem[];
  initialHolidays?: HolidayItem[];
  initialError?: string | null;
}

type TabType = "general" | "users" | "departments" | "holidays";

export function SettingsView({
  initialSettings,
  initialUsers,
  initialDepartments = [],
  initialAuditLogs,
  initialHolidays = [],
  initialError,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<TabType>("general");
  const [settings, setSettings] = useState<SystemSettingsState>(initialSettings);
  const [users, setUsers] = useState<UserItem[]>(initialUsers);
  const [departments, setDepartments] = useState<DepartmentItem[]>(initialDepartments);
  const [holidays, setHolidays] = useState<HolidayItem[]>(initialHolidays);
  const [isPending, startTransition] = useTransition();

  // Holiday modal state
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayMessage, setHolidayMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const holidayDateInputRef = useRef<HTMLInputElement>(null);

  // Status banners
  const [generalMessage, setGeneralMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userModalMessage, setUserModalMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Department modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentItem | null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptModalMessage, setDeptModalMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // New user form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<"ADMIN" | "HR" | "VIEWER">("HR");
  const [newPassword, setNewPassword] = useState("");

  const handleOpenCreateDept = () => {
    setEditingDept(null);
    setDeptName("");
    setDeptCode("");
    setDeptModalMessage(null);
    setDeptModalOpen(true);
  };

  const handleOpenEditDept = (dept: DepartmentItem) => {
    setEditingDept(dept);
    setDeptName(dept.name);
    setDeptCode(dept.code || "");
    setDeptModalMessage(null);
    setDeptModalOpen(true);
  };

  const handleSaveDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    setDeptModalMessage(null);

    startTransition(async () => {
      if (editingDept) {
        const res = await updateDepartment({
          id: editingDept.id,
          name: deptName,
          code: deptCode,
        });
        if (res.success) {
          const updatedId = res.department?.id || editingDept.id;
          setDepartments((prev) =>
            prev.map((d) =>
              d.id === editingDept.id
                ? {
                    ...d,
                    id: updatedId,
                    name: deptName.trim(),
                    code: deptCode.trim().toUpperCase() || null,
                  }
                : d
            )
          );
          setDeptModalOpen(false);
          setGeneralMessage({ type: "success", text: "Departemen berhasil diperbarui." });
        } else {
          setDeptModalMessage({ type: "error", text: res.error || "Gagal memperbarui departemen" });
        }
      } else {
        const res = await createDepartment({
          name: deptName,
          code: deptCode,
        });
        if (res.success && res.department) {
          setDepartments((prev) => [
            ...prev,
            res.department!,
          ]);
          setDeptModalOpen(false);
          setGeneralMessage({ type: "success", text: `Departemen "${deptName}" berhasil ditambahkan.` });
        } else {
          setDeptModalMessage({ type: "error", text: res.error || "Gagal menambahkan departemen" });
        }
      }
    });
  };

  const handleDeleteDept = (dept: DepartmentItem) => {
    if (!confirm(`Hapus departemen "${dept.name}"?`)) return;

    startTransition(async () => {
      const res = await deleteDepartment(dept.id);
      if (res.success) {
        setDepartments((prev) => prev.filter((d) => d.id !== dept.id));
        setGeneralMessage({ type: "success", text: `Departemen "${dept.name}" berhasil dihapus.` });
      } else {
        setGeneralMessage({ type: "error", text: res.error || "Gagal menghapus departemen" });
      }
    });
  };

  const handleOpenCreateHoliday = () => {
    setHolidayDate("");
    setHolidayName("");
    setHolidayMessage(null);
    setHolidayModalOpen(true);
  };

  const handleSaveHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    setHolidayMessage(null);

    startTransition(async () => {
      const res = await createHoliday({
        dateStr: holidayDate,
        name: holidayName,
      });

      if (res.success && res.holiday) {
        setHolidays((prev) => [...prev, res.holiday!].sort((a, b) => a.dateStr.localeCompare(b.dateStr)));
        setHolidayModalOpen(false);
        setGeneralMessage({ type: "success", text: `Hari libur "${res.holiday.name}" berhasil ditambahkan.` });
      } else {
        setHolidayMessage({ type: "error", text: res.error || "Gagal menambahkan hari libur" });
      }
    });
  };

  const handleDeleteHoliday = (holiday: HolidayItem) => {
    if (!confirm(`Hapus hari libur "${holiday.name}" (${holiday.dateStr})?`)) return;

    startTransition(async () => {
      const res = await deleteHoliday(holiday.id);
      if (res.success) {
        setHolidays((prev) => prev.filter((h) => h.id !== holiday.id));
        setGeneralMessage({ type: "success", text: `Hari libur "${holiday.name}" berhasil dihapus.` });
      } else {
        setGeneralMessage({ type: "error", text: res.error || "Gagal menghapus hari libur" });
      }
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralMessage(null);

    startTransition(async () => {
      const res = await updateSystemSettings(settings);
      if (res.success) {
        setGeneralMessage({ type: "success", text: id.settings.general.saveSuccess });
      } else {
        setGeneralMessage({ type: "error", text: res.error || "Gagal menyimpan pengaturan" });
      }
    });
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setUserModalMessage(null);

    startTransition(async () => {
      const res = await createUserAccount({
        name: newName,
        email: newEmail,
        role: newRole,
        password: newPassword,
      });

      if (res.success) {
        setUsers((prev) => [
          {
            id: `usr_${Date.now()}`,
            name: newName.trim(),
            email: newEmail.trim().toLowerCase(),
            role: newRole,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setUserModalOpen(false);
        setGeneralMessage({ type: "success", text: id.settings.users.createUserSuccess });
      } else {
        setUserModalMessage({ type: "error", text: res.error || "Gagal membuat pengguna" });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.settings.pageTitle}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          {id.settings.pageSubtitle}
        </p>
      </div>

      {initialError && (
        <div
          role="alert"
          className="p-3 bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded text-xs flex items-center justify-between"
        >
          <span>{initialError}</span>
        </div>
      )}

      <div className="flex border-b border-[var(--border)] gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveTab("general")}
          className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === "general"
              ? "border-b-2 border-[var(--brand)] text-[var(--foreground)] font-semibold bg-[var(--card-bg)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]/50"
          }`}
        >
          {id.settings.tabs.general}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === "users"
              ? "border-b-2 border-[var(--brand)] text-[var(--foreground)] font-semibold bg-[var(--card-bg)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]/50"
          }`}
        >
          {id.settings.tabs.users}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("departments")}
          className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === "departments"
              ? "border-b-2 border-[var(--brand)] text-[var(--foreground)] font-semibold bg-[var(--card-bg)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]/50"
          }`}
        >
          Departemen
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("holidays")}
          className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === "holidays"
              ? "border-b-2 border-[var(--brand)] text-[var(--foreground)] font-semibold bg-[var(--card-bg)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]/50"
          }`}
        >
          Hari Libur (Tanggal Merah)
        </button>
      </div>

      {generalMessage && (
        <div
          role="alert"
          className={`p-3 text-sm rounded-md border flex items-center justify-between ${
            generalMessage.type === "success"
              ? "bg-[var(--status-emerald-bg)] border-[var(--status-emerald)] text-[var(--status-emerald)]"
              : "bg-[var(--status-rose-bg)] border-[var(--status-rose)] text-[var(--status-rose)]"
          }`}
        >
          <span>{generalMessage.text}</span>
          <button
            type="button"
            onClick={() => setGeneralMessage(null)}
            className="text-xs font-semibold underline ml-4"
          >
            Tutup
          </button>
        </div>
      )}

      {activeTab === "general" && (
        <div className="p-6 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              {id.settings.general.title}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-1">
              {id.settings.general.subtitle}
            </p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="setting-timezone"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.general.timezone}
                </label>
                <select
                  id="setting-timezone"
                  value={settings.timezone}
                  onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                >
                  <option value="Asia/Jakarta">Asia/Jakarta (WIB: UTC+7)</option>
                  <option value="Asia/Makassar">Asia/Makassar (WITA: UTC+8)</option>
                  <option value="Asia/Jayapura">Asia/Jayapura (WIT: UTC+9)</option>
                </select>
                <p className="text-[11px] text-[var(--muted)]">
                  {id.settings.general.timezoneHelp}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setting-grace"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.general.graceMinutes}
                </label>
                <input
                  id="setting-grace"
                  type="number"
                  min="0"
                  max="120"
                  value={settings.graceMinutes}
                  onChange={(e) =>
                    setSettings({ ...settings, graceMinutes: parseInt(e.target.value || "0", 10) })
                  }
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] tabular-numbers"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  {id.settings.general.graceMinutesHelp}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="setting-duplicate"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.general.duplicateWindow}
                </label>
                <input
                  id="setting-duplicate"
                  type="number"
                  min="10"
                  max="600"
                  value={settings.duplicateWindowSec}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      duplicateWindowSec: parseInt(e.target.value || "60", 10),
                    })
                  }
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] tabular-numbers"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  {id.settings.general.duplicateWindowHelp}
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--foreground)]">
                  {id.settings.general.overtime}
                </span>
                <label className="flex items-center gap-3 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={settings.overtimeEnabled}
                    onChange={(e) =>
                      setSettings({ ...settings, overtimeEnabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-[var(--brand)] focus:ring-[var(--brand)] border-[var(--border)] cursor-pointer"
                  />
                  <span className="text-sm text-[var(--foreground)]">
                    {settings.overtimeEnabled ? "Aktif" : "Nonaktif (Sesuai Standar Laporan)"}
                  </span>
                </label>
                <p className="text-[11px] text-[var(--muted)]">
                  {id.settings.general.overtimeHelp}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border)] flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 bg-[var(--brand)] text-white text-sm font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
              >
                {isPending ? id.states.loading : id.settings.general.saveSettings}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {id.settings.users.title}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {id.settings.users.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserModalMessage(null);
                setUserModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-[var(--brand)] text-white text-xs font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors self-start sm:self-auto"
            >
              + {id.settings.users.addUser}
            </button>
          </div>

          <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-semibold">
                    <th className="px-4 py-3">{id.settings.users.name}</th>
                    <th className="px-4 py-3">{id.settings.users.email}</th>
                    <th className="px-4 py-3">{id.settings.users.role}</th>
                    <th className="px-4 py-3">{id.settings.users.createdAt}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-[var(--muted)]">
                        {id.settings.users.empty}
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--background)]/50 transition-colors">
                        <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                          {u.name}
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)] font-mono">
                          {u.email}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${
                              u.role === "ADMIN"
                                ? "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
                                : u.role === "HR"
                                ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                                : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {u.role === "ADMIN"
                              ? id.roles.ADMIN
                              : u.role === "HR"
                              ? id.roles.HR
                              : id.roles.VIEWER}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)] tabular-numbers">
                          {new Date(u.createdAt).toLocaleString("id-ID", {
                            timeZone: "Asia/Jakarta",
                            year: "numeric",
                            month: "short",
                            day: "2-digit",
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "holidays" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Hari Libur Nasional & Tanggal Merah
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Tanggal merah di hari kerja (Senin s/d Jumat) otomatis mengurangi kuota hari kerja bulanan menjadi 4 hari di minggu tersebut.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenCreateHoliday}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity shrink-0"
            >
              + Tambah Tanggal Merah
            </button>
          </div>

          <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-semibold">
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Nama Hari Libur</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {holidays.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-xs text-[var(--muted)]">
                        Belum ada tanggal merah yang didaftarkan.
                      </td>
                    </tr>
                  ) : (
                    holidays.map((h) => (
                      <tr key={h.id} className="hover:bg-[var(--background)]/50 transition-colors">
                        <td className="px-4 py-3 font-mono font-medium text-[var(--foreground)]">
                          {h.dateStr}
                        </td>
                        <td className="px-4 py-3 text-[var(--foreground)] font-medium">
                          {h.name}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDeleteHoliday(h)}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "departments" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                Manajemen Departemen
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Kelola divisi dan departemen kerja (misal: Graphic Design, IT, Operasional).
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenCreateDept}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--brand)] text-white text-xs font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors self-start sm:self-auto"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Tambah Departemen</span>
            </button>
          </div>

          <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-semibold">
                    <th className="px-4 py-3">Nama Departemen</th>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Jumlah Karyawan</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {departments.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-[var(--muted)]">
                        Belum ada departemen terdaftar.
                      </td>
                    </tr>
                  ) : (
                    departments.map((d) => (
                      <tr key={d.id} className="hover:bg-[var(--background)]/50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                          {d.name}
                        </td>
                        <td className="px-4 py-3 font-mono text-[var(--muted)]">
                          {d.code || "-"}
                        </td>
                        <td className="px-4 py-3 text-[var(--foreground)]">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                            {d.employeeCount} Karyawan
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditDept(d)}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--background)]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isPending || d.employeeCount > 0}
                            onClick={() => handleDeleteDept(d)}
                            title={d.employeeCount > 0 ? "Tidak dapat menghapus departemen yang masih memiliki karyawan" : "Hapus departemen"}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {userModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 id="modal-title" className="text-base font-bold text-[var(--foreground)]">
                {id.settings.users.modalTitle}
              </h3>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                {id.settings.users.modalSubtitle}
              </p>
            </div>

            {userModalMessage && (
              <div
                role="alert"
                className="p-2.5 text-xs rounded bg-[var(--status-rose-bg)] border border-[var(--status-rose)] text-[var(--status-rose)]"
              >
                {userModalMessage.text}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="user-name"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.users.name}
                </label>
                <input
                  id="user-name"
                  type="text"
                  required
                  placeholder="Misal: Ahmad Satria"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="user-email"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.users.email}
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  placeholder="nama@perusahaan.co.id"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="user-role"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.users.role}
                </label>
                <select
                  id="user-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as "ADMIN" | "HR" | "VIEWER")}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                >
                  <option value="HR">{id.roles.HR} (Operasional kehadiran & ekspor)</option>
                  <option value="ADMIN">{id.roles.ADMIN} (Akses penuh sistem)</option>
                  <option value="VIEWER">{id.roles.VIEWER} (Hanya melihat)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="user-password"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  {id.settings.users.password}
                </label>
                <input
                  id="user-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimal 8 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  {id.settings.users.passwordHelp}
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-[var(--border)] rounded-md hover:bg-[var(--background)] text-[var(--foreground)]"
                >
                  {id.actions.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-1.5 bg-[var(--brand)] text-white text-xs font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
                >
                  {isPending ? id.states.loading : id.settings.users.addUser}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deptModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-modal-title"
        >
          <div className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-md shadow-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 id="dept-modal-title" className="text-base font-semibold text-[var(--foreground)]">
                {editingDept ? "Edit Departemen" : "Tambah Departemen Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="text-[var(--muted)] hover:text-[var(--foreground)]"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            {deptModalMessage && (
              <div
                role="alert"
                className={`p-3 text-xs rounded-md border ${
                  deptModalMessage.type === "success"
                    ? "bg-[var(--status-emerald-bg)] border-[var(--status-emerald)] text-[var(--status-emerald)]"
                    : "bg-[var(--status-rose-bg)] border-[var(--status-rose)] text-[var(--status-rose)]"
                }`}
              >
                {deptModalMessage.text}
              </div>
            )}

            <form onSubmit={handleSaveDepartment} className="space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="dept-name"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  Nama Departemen <span className="text-rose-500">*</span>
                </label>
                <input
                  id="dept-name"
                  type="text"
                  required
                  placeholder="Misal: Graphic Design"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="dept-code"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  Kode Departemen (Singkatan)
                </label>
                <input
                  id="dept-code"
                  type="text"
                  placeholder="Misal: GD"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] font-mono uppercase focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  Kode singkat opsional untuk identifikasi di slip gaji atau laporan (misal: GD, IT, HR).
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-[var(--border)] rounded-md hover:bg-[var(--background)] text-[var(--foreground)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-1.5 bg-[var(--brand)] text-white text-xs font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
                >
                  {isPending ? "Menyimpan..." : editingDept ? "Perbarui" : "Simpan Departemen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {holidayModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="holiday-modal-title"
        >
          <div className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-md shadow-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 id="holiday-modal-title" className="text-base font-semibold text-[var(--foreground)]">
                Tambah Tanggal Merah / Libur Nasional
              </h3>
              <button
                type="button"
                onClick={() => setHolidayModalOpen(false)}
                className="text-[var(--muted)] hover:text-[var(--foreground)]"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            {holidayMessage && (
              <div
                role="alert"
                className={`p-3 text-xs rounded-md border ${
                  holidayMessage.type === "success"
                    ? "bg-[var(--status-emerald-bg)] border-[var(--status-emerald)] text-[var(--status-emerald)]"
                    : "bg-[var(--status-rose-bg)] border-[var(--status-rose)] text-[var(--status-rose)]"
                }`}
              >
                {holidayMessage.text}
              </div>
            )}

            <form onSubmit={handleSaveHoliday} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="holiday-date"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  Tanggal Libur <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <input
                    ref={holidayDateInputRef}
                    id="holiday-date"
                    type="date"
                    required
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {}
                    }}
                    style={{ colorScheme: "dark" }}
                    className="w-full text-sm pl-11 pr-28 py-2.5 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] font-mono cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
                  />
                  <div
                    onClick={() => {
                      try {
                        holidayDateInputRef.current?.showPicker();
                      } catch {}
                    }}
                    className="absolute left-3.5 flex items-center cursor-pointer text-sky-400 hover:text-sky-300"
                    title="Buka kalender"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        holidayDateInputRef.current?.showPicker();
                      } catch {}
                    }}
                    className="absolute right-2 px-2.5 py-1 text-xs font-semibold rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/40 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Klik untuk memilih tanggal dari kalender"
                  >
                    <svg className="w-3.5 h-3.5 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>Pilih Kalender</span>
                  </button>
                </div>
                {holidayDate ? (
                  <p className="text-xs text-sky-400 font-medium pt-0.5 flex items-center gap-1.5">
                    <span>📅</span>
                    <span className="font-semibold">
                      {new Date(holidayDate + "T00:00:00").toLocaleDateString("id-ID", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </p>
                ) : (
                  <p className="text-[11px] text-[var(--muted)]">
                    Klik kolom atau tombol Pilih Kalender untuk memilih tanggal, bulan, dan tahun.
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="holiday-name"
                  className="block text-xs font-semibold text-[var(--foreground)]"
                >
                  Keterangan / Nama Hari Libur <span className="text-rose-500">*</span>
                </label>
                <input
                  id="holiday-name"
                  type="text"
                  required
                  placeholder="Misal: Hari Kemerdekaan RI"
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]"
                />
                <p className="text-[11px] text-[var(--muted)]">
                  Jika hari libur jatuh di hari kerja (Senin s/d Jumat), kewajiban kerja bulan tersebut otomatis berkurang 1 hari.
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHolidayModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-[var(--border)] rounded-md hover:bg-[var(--background)] text-[var(--foreground)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-1.5 bg-[var(--brand)] text-white text-xs font-semibold rounded-md shadow-xs hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
                >
                  {isPending ? "Menyimpan..." : "Simpan Tanggal Merah"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
