"use client";

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import {
  type SystemSettingsState,
  type UserItem,
  type AuditItem,
  updateSystemSettings,
  createUserAccount,
} from "./actions";

interface SettingsViewProps {
  initialSettings: SystemSettingsState;
  initialUsers: UserItem[];
  initialAuditLogs: AuditItem[];
}

type TabType = "general" | "users" | "audit";

export function SettingsView({
  initialSettings,
  initialUsers,
  initialAuditLogs,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<TabType>("general");
  const [settings, setSettings] = useState<SystemSettingsState>(initialSettings);
  const [users, setUsers] = useState<UserItem[]>(initialUsers);
  const [isPending, startTransition] = useTransition();

  // Status banners
  const [generalMessage, setGeneralMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userModalMessage, setUserModalMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // New user form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<"ADMIN" | "HR" | "VIEWER">("HR");
  const [newPassword, setNewPassword] = useState("");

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
      {/* Header */}
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          {id.settings.pageTitle}
        </h1>
        <p className="text-sm text-[var(--muted)] mt-0.5">
          {id.settings.pageSubtitle}
        </p>
      </div>

      {/* Tabs */}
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
          onClick={() => setActiveTab("audit")}
          className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
            activeTab === "audit"
              ? "border-b-2 border-[var(--brand)] text-[var(--foreground)] font-semibold bg-[var(--card-bg)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--card-bg)]/50"
          }`}
        >
          {id.settings.tabs.audit}
        </button>
      </div>

      {/* Global alert banner */}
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

      {/* Tab 1: General Settings */}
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
              {/* Timezone */}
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

              {/* Grace Minutes */}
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

              {/* Duplicate Window */}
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

              {/* Overtime Toggle */}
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

      {/* Tab 2: User Management */}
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

      {/* Tab 3: Audit Trail Viewer */}
      {activeTab === "audit" && (
        <div className="space-y-4">
          <div className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              {id.settings.audit.title}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {id.settings.audit.subtitle}
            </p>
          </div>

          <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-semibold">
                    <th className="px-4 py-3">{id.settings.audit.timestamp}</th>
                    <th className="px-4 py-3">{id.settings.audit.action}</th>
                    <th className="px-4 py-3">{id.settings.audit.entity}</th>
                    <th className="px-4 py-3">{id.settings.audit.user}</th>
                    <th className="px-4 py-3">{id.settings.audit.details}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {initialAuditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-xs text-[var(--muted)]">
                        {id.settings.audit.empty}
                      </td>
                    </tr>
                  ) : (
                    initialAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--background)]/50 transition-colors">
                        <td className="px-4 py-3 text-[var(--muted)] tabular-numbers whitespace-nowrap">
                          {new Date(log.occurredAt).toLocaleString("id-ID", {
                            timeZone: "Asia/Jakarta",
                            year: "numeric",
                            month: "2-digit",
                            day: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)]">
                          {log.entityType}
                          {log.entityId && ` (${log.entityId})`}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--foreground)]">
                          {log.userName || log.userEmail || id.settings.audit.systemActor}
                        </td>
                        <td className="px-4 py-3 text-[var(--muted)] font-mono text-[11px] max-w-xs truncate" title={log.details || ""}>
                          {log.details || "-"}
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

      {/* Add User Modal */}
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
    </div>
  );
}
