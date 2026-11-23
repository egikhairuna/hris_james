"use client";

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import { approveDevice, updateDevice, requestUserListFromDevice } from "./actions";
import { useCurrentUser } from "@/lib/auth-client";

type DeviceRow = {
  id: string;
  sn: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "DISABLED";
  timezone: string;
  lastSeenAt: string | null;
  lastIp: string | null;
  firmware: string | null;
  pushver: string | null;
  _count: { punches: number; rawRequests: number; ingestErrors: number };
};

function StatusBadge({ status }: { status: DeviceRow["status"] }) {
  const styles: Record<string, string> = {
    PENDING:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
    ACTIVE:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200",
    DISABLED:
      "bg-[var(--border)] text-[var(--muted)]",
  };
  const labels: Record<string, string> = {
    PENDING: id.device.statusPending,
    ACTIVE: id.device.statusActive,
    DISABLED: id.device.statusDisabled,
  };
  return (
    <span
      className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return id.device.neverSeen;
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

function DeviceEditForm({
  device,
  onClose,
}: {
  device: DeviceRow;
  onClose: () => void;
}) {
  const [name, setName] = useState(device.name);
  const [tz, setTz] = useState(device.timezone);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await updateDevice(device.id, {
        name,
        timezone: tz,
      });
      if (result.success) {
        setFeedback(id.device.updateSuccess);
        setTimeout(onClose, 800);
      } else {
        setFeedback(result.error ?? "Error");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-3">
      <div>
        <label
          htmlFor={`name-${device.id}`}
          className="block text-xs font-medium text-[var(--muted)] mb-1"
        >
          {id.device.deviceName}
        </label>
        <input
          id={`name-${device.id}`}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
        />
      </div>
      <div>
        <label
          htmlFor={`tz-${device.id}`}
          className="block text-xs font-medium text-[var(--muted)] mb-1"
        >
          {id.device.timezone}
        </label>
        <input
          id={`tz-${device.id}`}
          type="text"
          value={tz}
          onChange={(e) => setTz(e.target.value)}
          required
          className="w-full px-3 py-2 text-sm border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
        />
      </div>
      {feedback && (
        <p className="text-xs text-[var(--status-emerald)]" role="status">
          {feedback}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 disabled:opacity-50"
        >
          {id.actions.save}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          {id.actions.cancel}
        </button>
      </div>
    </form>
  );
}

function DeviceCard({ device }: { device: DeviceRow }) {
  const { isAdmin } = useCurrentUser();
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleApprove() {
    startTransition(async () => {
      const result = await approveDevice(device.id);
      if (result.success) {
        setFeedback(id.device.approveSuccess);
      } else {
        setFeedback(result.error ?? "Error");
      }
    });
  }

  function handleRequestUserList() {
    startTransition(async () => {
      const result = await requestUserListFromDevice(device.id);
      if (result.success) {
        setFeedback(id.device.commandQueued);
      } else {
        setFeedback(result.error ?? "Error");
      }
    });
  }

  return (
    <div className="border border-[var(--border)] rounded-md bg-[var(--card-bg)]">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--background)] rounded-md"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-3 min-w-0">
          <StatusBadge status={device.status} />
          <span className="text-sm font-semibold text-[var(--foreground)] truncate">
            {device.name}
          </span>
          <span className="text-xs font-mono text-[var(--muted)]">
            {device.sn}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs text-[var(--muted)] shrink-0 tabular-numbers">
          <span title={id.device.punchCount}>
            {device._count.punches} ketukan
          </span>
          {device._count.ingestErrors > 0 && (
            <span
              className="text-[var(--status-rose)]"
              title={id.device.errorCount}
            >
              {device._count.ingestErrors} error
            </span>
          )}
          <span className="hidden sm:inline">
            {formatTimestamp(device.lastSeenAt)}
          </span>
          <svg
            className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] px-4 py-4 space-y-3">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 text-xs">
            <div>
              <dt className="text-[var(--muted)]">{id.device.serialNumber}</dt>
              <dd className="font-mono font-semibold text-[var(--foreground)]">
                {device.sn}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.lastIp}</dt>
              <dd className="font-mono text-[var(--foreground)]">
                {device.lastIp ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.firmware}</dt>
              <dd className="text-[var(--foreground)]">
                {device.firmware ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.pushVersion}</dt>
              <dd className="text-[var(--foreground)]">
                {device.pushver ?? "-"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.timezone}</dt>
              <dd className="text-[var(--foreground)]">{device.timezone}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.lastSeen}</dt>
              <dd className="text-[var(--foreground)] tabular-numbers">
                {formatTimestamp(device.lastSeenAt)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.rawRequestCount}</dt>
              <dd className="text-[var(--foreground)]">
                {device._count.rawRequests}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">{id.device.errorCount}</dt>
              <dd
                className={
                  device._count.ingestErrors > 0
                    ? "text-[var(--status-rose)] font-semibold"
                    : "text-[var(--foreground)]"
                }
              >
                {device._count.ingestErrors}
              </dd>
            </div>
          </dl>

          {feedback && (
            <p className="text-xs text-[var(--status-emerald)]" role="status">
              {feedback}
            </p>
          )}

          {isAdmin && (
            <div className="flex flex-wrap gap-2 pt-1">
              {device.status === "PENDING" && (
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isPending}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--status-emerald)] text-white hover:opacity-90 disabled:opacity-50"
                >
                  {id.device.approveDevice}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                {id.device.editDevice}
              </button>
              {device.status === "ACTIVE" && (
                <button
                  type="button"
                  onClick={handleRequestUserList}
                  disabled={isPending}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[var(--border)] text-[var(--status-sky)] hover:bg-[var(--status-sky-bg)]"
                >
                  {id.device.requestUserList}
                </button>
              )}
            </div>
          )}

          {isAdmin && editing && (
            <DeviceEditForm
              device={device}
              onClose={() => setEditing(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function DeviceList({
  devices,
  pendingCount,
}: {
  devices: DeviceRow[];
  pendingCount: number;
}) {
  const [filter, setFilter] = useState<"ALL" | "PENDING">("ALL");

  const filtered =
    filter === "PENDING"
      ? devices.filter((d) => d.status === "PENDING")
      : devices;

  if (devices.length === 0) {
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
            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
        <p className="text-sm font-semibold text-[var(--foreground)]">
          {id.device.emptyState}
        </p>
        <p className="text-xs text-[var(--muted)] mt-1 max-w-sm mx-auto">
          {id.device.emptyHint}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
            filter === "ALL"
              ? "bg-[var(--brand)] text-white"
              : "border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
          }`}
        >
          {id.device.allDevices} ({devices.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("PENDING")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
            filter === "PENDING"
              ? "bg-amber-600 text-white"
              : "border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
          }`}
        >
          {id.device.pendingDevices}
          {pendingCount > 0 && (
            <span className="ml-1.5 inline-flex px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-[var(--muted)] py-4 text-center">
          Tidak ada perangkat dengan filter ini.
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map((device) => (
            <DeviceCard key={device.id} device={device} />
          ))}
        </div>
      )}
    </div>
  );
}
