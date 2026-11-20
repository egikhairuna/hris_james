"use client";

// Live Attendance Board Component
// Real-time SSE tap streaming, connection fallback, device health strip, and animated ledger.
// Governing Rule: R-02 (no em dashes)

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { id } from "@/lib/i18n/id";
import { LiveBoardData, LiveTapItem, getLiveBoardData } from "./actions/live";

interface LiveBoardProps {
  initialData: LiveBoardData;
}

type ConnectionStatus = "live" | "reconnecting" | "polling";

export function LiveBoard({ initialData }: LiveBoardProps) {
  const [data, setData] = useState<LiveBoardData>(initialData);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("live");
  const [recentTaps, setRecentTaps] = useState<LiveTapItem[]>(initialData.recentTaps);
  const [counts, setCounts] = useState(initialData.counts);
  const [newTapIds, setNewTapIds] = useState<Set<string>>(new Set());

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Poll server action for latest data (used in polling mode or on new taps)
  const refreshData = async () => {
    try {
      const refreshed = await getLiveBoardData(data.dateStr);
      if (!refreshed.error) {
        setData(refreshed);
        setCounts(refreshed.counts);
        setRecentTaps(refreshed.recentTaps);
      }
    } catch {
      // Keep existing data on transient network failure
    }
  };

  useEffect(() => {
    let isSubscribed = true;

    function connectSSE() {
      if (typeof window === "undefined") return;

      // Close previous instance if open
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      const es = new EventSource("/api/live/stream");
      eventSourceRef.current = es;

      es.onopen = () => {
        if (!isSubscribed) return;
        setConnectionStatus("live");
        reconnectAttemptsRef.current = 0;
        if (pollingTimerRef.current) {
          clearInterval(pollingTimerRef.current);
          pollingTimerRef.current = null;
        }
      };

      es.addEventListener("TAP", (event: MessageEvent) => {
        if (!isSubscribed) return;
        try {
          const payload = JSON.parse(event.data);
          const tapId = event.lastEventId || `tap_${Date.now()}_${payload.pin}`;

          // Formatted time for tap
          const punchDate = new Date(payload.punchTime);
          const timeFormatted = new Intl.DateTimeFormat("id-ID", {
            timeZone: "Asia/Jakarta",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          }).format(punchDate);

          const hourNum = parseInt(
            new Intl.DateTimeFormat("en-US", {
              timeZone: "Asia/Jakarta",
              hour: "numeric",
              hour12: false,
            }).format(punchDate),
            10
          );
          const punchType = hourNum < 13 ? "MASUK" : "KELUAR";

          const newTap: LiveTapItem = {
            id: tapId,
            pin: payload.pin,
            employeeName: payload.name || `PIN ${payload.pin}`,
            punchTime: payload.punchTime,
            timeFormatted,
            punchType,
            deviceSn: payload.sn || "TERMINAL",
            deviceName: payload.deviceName || "Terminal ADMS",
          };

          // Mark as animated
          setNewTapIds((prev) => new Set(prev).add(tapId));
          setRecentTaps((prev) => [newTap, ...prev.slice(0, 49)]);

          // Refresh counts
          refreshData();

          // Clear animation state after 1.5s
          setTimeout(() => {
            if (isSubscribed) {
              setNewTapIds((prev) => {
                const next = new Set(prev);
                next.delete(tapId);
                return next;
              });
            }
          }, 1500);
        } catch {
          // Ignore malformed SSE data
        }
      });

      es.addEventListener("DEVICE_STATUS", () => {
        if (isSubscribed) refreshData();
      });

      es.onerror = () => {
        if (!isSubscribed) return;
        es.close();
        reconnectAttemptsRef.current += 1;

        if (reconnectAttemptsRef.current >= 3) {
          // Fall back to polling mode every 10 seconds
          setConnectionStatus("polling");
          if (!pollingTimerRef.current) {
            pollingTimerRef.current = setInterval(refreshData, 10000);
          }
        } else {
          setConnectionStatus("reconnecting");
          // Reconnect with backoff
          setTimeout(connectSSE, Math.min(3000 * reconnectAttemptsRef.current, 10000));
        }
      };
    }

    connectSSE();

    return () => {
      isSubscribed = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
      }
    };
  }, [data.dateStr]);

  const statCards = [
    {
      label: id.attendance.sudahMasuk,
      count: counts.sudahMasuk,
      color: "text-emerald-700 dark:text-emerald-400",
      border: "border-emerald-200 dark:border-emerald-900/60",
      bg: "bg-emerald-50/40 dark:bg-emerald-950/20",
    },
    {
      label: id.attendance.belumMasuk,
      count: counts.belumMasuk,
      color: "text-slate-700 dark:text-slate-300",
      border: "border-slate-200 dark:border-slate-800",
      bg: "bg-[var(--card-bg)]",
    },
    {
      label: id.attendance.terlambat,
      count: counts.terlambat,
      color: "text-amber-700 dark:text-amber-400",
      border: "border-amber-200 dark:border-amber-900/60",
      bg: "bg-amber-50/40 dark:bg-amber-950/20",
    },
    {
      label: id.attendance.sudahPulang,
      count: counts.sudahPulang,
      color: "text-blue-700 dark:text-blue-400",
      border: "border-blue-200 dark:border-blue-900/60",
      bg: "bg-blue-50/40 dark:bg-blue-950/20",
    },
    {
      label: id.attendance.belumTerjadwal,
      count: counts.belumTerjadwal,
      color: "text-slate-500 dark:text-slate-400",
      border: "border-slate-200 dark:border-slate-800",
      bg: "bg-[var(--card-bg)]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header with Real-Time Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {id.nav.liveBoard}
            </h1>

            {/* Connection Indicator Badge */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                connectionStatus === "live"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : connectionStatus === "reconnecting"
                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
              role="status"
              aria-live="polite"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "live"
                    ? "bg-emerald-600 dark:bg-emerald-400 animate-pulse"
                    : connectionStatus === "reconnecting"
                    ? "bg-amber-500 animate-ping"
                    : "bg-slate-400"
                }`}
                aria-hidden="true"
              />
              <span>
                {connectionStatus === "live"
                  ? id.live.connectionLive
                  : connectionStatus === "reconnecting"
                  ? id.live.connectionReconnecting
                  : id.live.connectionOffline}
              </span>
            </div>
          </div>

          <p className="text-sm text-[var(--muted)] mt-0.5">
            Monitoring kehadiran pegawai secara langsung dari terminal ADMS ({data.dateStr}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/employees/pending"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            <span>{id.nav.pendingApproval}</span>
            <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
              {data.pendingCount}
            </span>
          </Link>
          <Link
            href="/reports"
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
          >
            {id.actions.export}
          </Link>
        </div>
      </div>

      {/* Device Health Strip (Section 4.1) */}
      <section
        aria-label={id.live.terminalStatus}
        className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--foreground)]">
              {id.live.terminalStatus}:
            </span>
            {data.devices.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                Menunggu Registrasi Terminal (Hubungkan port 3000 /iclock/cdata)
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {data.devices.map((dev) => (
                  <div key={dev.sn} className="inline-flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        dev.isOnline
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          dev.isOnline ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {dev.name} ({dev.sn})
                      </span>
                    </span>

                    {dev.hasClockDrift && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                        title={id.live.driftWarning}
                      >
                        Selisih Waktu &gt;5 mnt
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 text-[var(--muted)]">
            <span>
              Protokol:{" "}
              <strong className="text-[var(--foreground)] font-normal font-mono">
                ADMS HTTP
              </strong>
            </span>
            <span>
              {id.live.lastActivity}:{" "}
              <strong className="text-[var(--foreground)] font-normal">
                {recentTaps[0] ? recentTaps[0].timeFormatted : "Belum ada"}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* Today Counts Grid */}
      <section aria-label="Ringkasan Kehadiran Hari Ini">
        <h2 className="sr-only">Statistik Kehadiran Hari Ini</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {statCards.map((card) => (
            <div
              key={card.label}
              className={`p-4 rounded-md border ${card.border} ${card.bg} flex flex-col justify-between`}
            >
              <div className="text-xs font-medium text-[var(--muted)]">{card.label}</div>
              <div className={`text-2xl font-bold tabular-numbers mt-2 ${card.color}`}>
                {card.count}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Tap Ledger & Event Stream */}
      <section
        aria-label={id.live.recentTapsTitle}
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.live.recentTapsTitle}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {id.live.recentTapsSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--muted)] tabular-numbers">
              {recentTaps.length} rekaman
            </span>
            <span className="text-xs font-mono text-[var(--muted)]">[REAL DATA]</span>
          </div>
        </div>

        {recentTaps.length === 0 ? (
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
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-[var(--foreground)] mt-3">
              {id.live.emptyTaps}
            </h3>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
              {id.live.emptyTapsHint}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-4 py-3">
                    Waktu (WIB)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    PIN
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Nama Pegawai
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tipe Tap
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Terminal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {recentTaps.map((tap) => {
                  const isNew = newTapIds.has(tap.id);
                  return (
                    <tr
                      key={tap.id}
                      className={`hover:bg-[var(--border)]/40 motion-safe:transition-opacity motion-safe:duration-200 ${
                        isNew ? "opacity-100 bg-emerald-50/50 dark:bg-emerald-950/30" : "opacity-100"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-medium text-[var(--foreground)]">
                        {tap.timeFormatted}
                      </td>
                      <td className="px-4 py-3 font-mono text-[var(--muted)]">{tap.pin}</td>
                      <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                        {tap.employeeName}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                            tap.punchType === "MASUK"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                          }`}
                        >
                          {tap.punchType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[var(--muted)] font-mono">
                        {tap.deviceName} ({tap.deviceSn})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function LiveBoardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="h-6 w-36 bg-[var(--border)] rounded" />
          <div className="h-4 w-72 bg-[var(--border)] rounded mt-1.5" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-10 w-28 bg-[var(--border)] rounded" />
          <div className="h-10 w-24 bg-[var(--border)] rounded" />
        </div>
      </div>

      <div className="h-12 bg-[var(--border)] rounded-md" />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 bg-[var(--border)] rounded-md" />
        ))}
      </div>

      <div className="h-64 bg-[var(--border)] rounded-md" />
    </div>
  );
}
