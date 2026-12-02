"use client";

// Live Attendance Board Component
// Features 375px responsive layout, date picker with historical mode, employee photo thumbnails,
// SSE exponential backoff with Last-Event-ID resume against circular replay buffer,
// 4-state connection badge, subtle visual pulse & optional Web Audio chime,
// and KPI card segment filtering for the tap ledger.
// Governing Rule: R-02 (no em dashes)

import { useState, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import {
  LiveBoardData,
  LiveNotCheckedInEmployee,
  LiveTapItem,
  LiveSegment,
  getLiveBoardData,
} from "./actions/live";
import { adjustEmployeeDayStatus } from "./employees/actions";
import { EmployeeAvatar } from "@/components/EmployeeAvatar";
import { useCurrentUser } from "@/lib/auth-client";

interface LiveBoardProps {
  initialData: LiveBoardData;
}

type ConnectionStatus = "live" | "reconnecting" | "polling" | "historical";

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Tone 1: 880Hz (A5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(880, now);
    gain1.gain.setValueAtTime(0.04, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.12);

    // Tone 2: 1174.66Hz (D6)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(1174.66, now + 0.08);
    gain2.gain.setValueAtTime(0.04, now + 0.08);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.08);
    osc2.stop(now + 0.22);
  } catch {
    // Audio autoplay blocked or unsupported
  }
}

export function LiveBoard({ initialData }: LiveBoardProps) {
  const { canMutate } = useCurrentUser();
  const [data, setData] = useState<LiveBoardData>(initialData);
  const [selectedDate, setSelectedDate] = useState<string>(initialData.dateStr);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    initialData.isHistorical ? "historical" : "live"
  );
  const [recentTaps, setRecentTaps] = useState<LiveTapItem[]>(initialData.recentTaps);
  const [counts, setCounts] = useState(initialData.counts);
  const [activeSegment, setActiveSegment] = useState<LiveSegment>("ALL");
  const [newTapIds, setNewTapIds] = useState<Set<string>>(new Set());

  // Quick declare modal for Belum Masuk employees
  const [declareModal, setDeclareModal] = useState<{
    isOpen: boolean;
    employee: LiveNotCheckedInEmployee | null;
    statusType: "SAKIT" | "IZIN" | "LIBUR";
    reason: string;
  }>({
    isOpen: false,
    employee: null,
    statusType: "IZIN",
    reason: "",
  });
  const [declareLoading, setDeclareLoading] = useState(false);
  const [declareError, setDeclareError] = useState<string | null>(null);
  const [declareFeedback, setDeclareFeedback] = useState<string | null>(null);

  // Preferences: audio chime (default false) and visual pulse (default true)
  const [audioChimeEnabled, setAudioChimeEnabled] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem("absensi_audio_chime") === "true";
    } catch {
      return false;
    }
  });
  const [visualPulseEnabled] = useState(true);

  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastEventIdRef = useRef<string | null>(null);

  const toggleAudioChime = () => {
    const nextVal = !audioChimeEnabled;
    setAudioChimeEnabled(nextVal);
    try {
      localStorage.setItem("absensi_audio_chime", String(nextVal));
    } catch {
      // Ignore localStorage access failures
    }
  };

  const handleDateChange = (newDateStr: string) => {
    setSelectedDate(newDateStr);
    router.replace(`/?d=${newDateStr}`, { scroll: false });

    startTransition(async () => {
      const refreshed = await getLiveBoardData(newDateStr);
      setData(refreshed);
      setCounts(refreshed.counts);
      setRecentTaps(refreshed.recentTaps);
      setActiveSegment("ALL");
      setConnectionStatus(refreshed.isHistorical ? "historical" : "live");
    });
  };

  // Poll server action for latest data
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

  // SSE Stream Connection with Exponential Backoff and Last-Event-ID Replay
  useEffect(() => {
    if (data.isHistorical) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
      return;
    }

    let isSubscribed = true;

    function connectSSE() {
      if (typeof window === "undefined" || !isSubscribed) return;

      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      const streamUrl = lastEventIdRef.current
        ? `/api/live/stream?lastEventId=${encodeURIComponent(lastEventIdRef.current)}`
        : "/api/live/stream";

      const es = new EventSource(streamUrl);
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
          lastEventIdRef.current = event.lastEventId || tapId;

          const punchDate = new Date(payload.punchTime);
          const timeFormatted = new Intl.DateTimeFormat("id-ID", {
            timeZone: "Asia/Jakarta",
            hour: "2-digit",
            minute: "2-digit",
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
            employeeId: payload.employeeId,
            employeeNo: payload.employeeNo,
            photoPath: payload.photoPath,
            photoUpdatedAt: payload.photoUpdatedAt,
            employeeName: payload.name || `PIN ${payload.pin}`,
            punchTime: payload.punchTime,
            timeFormatted,
            punchType,
            direction: punchType,
            statusChip: {
              label: punchType === "MASUK" ? "Masuk" : "Keluar",
              tone: punchType === "MASUK" ? "emerald" : "blue",
            },
            segments: ["ALL", "SUDAH_MASUK"],
            deviceSn: payload.sn || "TERMINAL",
            deviceName: payload.deviceName || "Terminal ADMS",
          };

          // Trigger visual pulse
          if (visualPulseEnabled) {
            setNewTapIds((prev) => new Set(prev).add(tapId));
          }

          // Trigger audio chime if enabled
          if (audioChimeEnabled) {
            playChime();
          }

          setRecentTaps((prev) => [newTap, ...prev.slice(0, 49)]);
          refreshData();

          // Fade out visual pulse after 2 seconds
          setTimeout(() => {
            if (isSubscribed) {
              setNewTapIds((prev) => {
                const next = new Set(prev);
                next.delete(tapId);
                return next;
              });
            }
          }, 2000);
        } catch {
          // Ignore malformed event payload
        }
      });

      es.addEventListener("DEVICE_STATUS", () => {
        if (isSubscribed) refreshData();
      });

      es.onerror = () => {
        if (!isSubscribed) return;
        es.close();
        reconnectAttemptsRef.current += 1;

        if (reconnectAttemptsRef.current >= 4) {
          // Fall back to polling mode every 10 seconds
          setConnectionStatus("polling");
          if (!pollingTimerRef.current) {
            pollingTimerRef.current = setInterval(refreshData, 10000);
          }
        } else {
          setConnectionStatus("reconnecting");
          // Exponential backoff: 1s, 2s, 4s, 8s... max 30s
          const delay = Math.min(
            1000 * Math.pow(2, reconnectAttemptsRef.current - 1),
            30000
          );
          setTimeout(connectSSE, delay);
        }
      };
    }

    connectSSE();

    return () => {
      isSubscribed = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (pollingTimerRef.current) {
        clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, [data.isHistorical, data.dateStr, audioChimeEnabled, visualPulseEnabled]);

  // Filter recent taps by active segment
  const filteredTaps = recentTaps.filter((tap) => {
    if (activeSegment === "ALL") return true;
    return tap.segments.includes(activeSegment);
  });

  const statCards: {
    segment: LiveSegment;
    label: string;
    count: number;
    color: string;
    border: string;
    bg: string;
    activeBorder: string;
  }[] = [
    {
      segment: "SUDAH_MASUK",
      label: id.attendance.sudahMasuk,
      count: counts.sudahMasuk,
      color: "text-emerald-700 dark:text-emerald-400",
      border: "border-emerald-200 dark:border-emerald-900/60",
      bg: "bg-emerald-50/40 dark:bg-emerald-950/20",
      activeBorder: "ring-2 ring-emerald-600 dark:ring-emerald-400 border-emerald-500",
    },
    {
      segment: "BELUM_MASUK",
      label: id.attendance.belumMasuk,
      count: counts.belumMasuk,
      color: "text-slate-700 dark:text-slate-300",
      border: "border-slate-200 dark:border-slate-800",
      bg: "bg-[var(--card-bg)]",
      activeBorder: "ring-2 ring-slate-600 dark:ring-slate-400 border-slate-500",
    },
    {
      segment: "TERLAMBAT",
      label: id.attendance.terlambat,
      count: counts.terlambat,
      color: "text-amber-700 dark:text-amber-400",
      border: "border-amber-200 dark:border-amber-900/60",
      bg: "bg-amber-50/40 dark:bg-amber-950/20",
      activeBorder: "ring-2 ring-amber-600 dark:ring-amber-400 border-amber-500",
    },
    {
      segment: "SUDAH_PULANG",
      label: id.attendance.sudahPulang,
      count: counts.sudahPulang,
      color: "text-blue-700 dark:text-blue-400",
      border: "border-blue-200 dark:border-blue-900/60",
      bg: "bg-blue-50/40 dark:bg-blue-950/20",
      activeBorder: "ring-2 ring-blue-600 dark:ring-blue-400 border-blue-500",
    },
    {
      segment: "BELUM_TERJADWAL",
      label: "Tidak Masuk",
      count: counts.belumTerjadwal,
      color: "text-slate-600 dark:text-slate-300",
      border: "border-slate-200 dark:border-slate-800",
      bg: "bg-[var(--card-bg)]",
      activeBorder: "ring-2 ring-slate-500 dark:ring-slate-300 border-slate-400",
    },
  ];

  const handleKpiClick = (segment: LiveSegment) => {
    setDeclareFeedback(null);
    if (activeSegment === segment) {
      setActiveSegment("ALL");
    } else {
      setActiveSegment(segment);
    }
  };

  const openDeclareModal = (
    emp: LiveNotCheckedInEmployee,
    statusType: "SAKIT" | "IZIN" | "LIBUR"
  ) => {
    setDeclareError(null);
    setDeclareModal({
      isOpen: true,
      employee: emp,
      statusType,
      reason: "",
    });
  };

  const handleConfirmDeclare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declareModal.employee) return;
    setDeclareLoading(true);
    setDeclareError(null);
    try {
      const targetEmp = declareModal.employee;
      const targetStatus = declareModal.statusType;
      const res = await adjustEmployeeDayStatus({
        employeeId: targetEmp.id,
        dateStr: data.dateStr,
        statusType: targetStatus,
        reason: declareModal.reason.trim() || undefined,
      });

      if (!res.success) {
        setDeclareError(res.error || "Gagal memperbarui status kehadiran.");
        return;
      }

      const labelMap = { SAKIT: "Sakit", IZIN: "Izin", LIBUR: "Libur" };
      setDeclareModal({ isOpen: false, employee: null, statusType: "IZIN", reason: "" });
      setDeclareFeedback(
        `${targetEmp.name} berhasil ditandai ${labelMap[targetStatus]} untuk tanggal ${data.dateStr}.`
      );

      const refreshed = await getLiveBoardData(data.dateStr);
      setData(refreshed);
      setRecentTaps(refreshed.recentTaps);
      setCounts(refreshed.counts);
    } catch (err: unknown) {
      setDeclareError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setDeclareLoading(false);
    }
  };

  const todayWib = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  return (
    <div className="space-y-6">
      {/* Header with Title, Date Picker, Connection Status, Audio Chime Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {id.nav.liveBoard}
            </h1>

            {/* 4 Distinct Connection Badge States */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                connectionStatus === "live"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : connectionStatus === "reconnecting"
                  ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-300"
                  : connectionStatus === "historical"
                  ? "border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              }`}
              role="status"
              aria-live="polite"
              title="Koneksi stream browser ke server web aktif"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "live"
                    ? "bg-emerald-600 dark:bg-emerald-400 animate-pulse"
                    : connectionStatus === "reconnecting"
                    ? "bg-amber-500 animate-ping"
                    : connectionStatus === "historical"
                    ? "bg-slate-500"
                    : "bg-slate-400"
                }`}
                aria-hidden="true"
              />
              <span>
                {connectionStatus === "live"
                  ? "Sinkronisasi Layar Aktif"
                  : connectionStatus === "reconnecting"
                  ? "Menghubungkan ulang..."
                  : connectionStatus === "historical"
                  ? "Historis (Jeda)"
                  : "Terputus (Mode Polling)"}
              </span>
            </div>

            {/* Audio Chime Notification Toggle */}
            <button
              type="button"
              onClick={toggleAudioChime}
              title={audioChimeEnabled ? "Notifikasi suara aktif. Klik untuk mematikan" : "Notifikasi suara mati. Klik untuk mengaktifkan"}
              aria-label={audioChimeEnabled ? "Nonaktifkan bel audio presensi" : "Aktifkan bel audio presensi"}
              className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-0.5 text-xs font-medium rounded-full border transition-colors focus-visible:outline-2 ${
                audioChimeEnabled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {audioChimeEnabled ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M11 5L6 9H2v6h4l5 4V5z" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                )}
              </svg>
              <span>{audioChimeEnabled ? "Bel Aktif" : "Bel Senyap"}</span>
            </button>
          </div>

          <p className="text-sm text-[var(--muted)] mt-0.5">
            Monitoring kehadiran pegawai Real-Time ({data.dateStr}).
          </p>
        </div>

        {/* Date Picker Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-1">
            <label htmlFor="live-date" className="sr-only">
              Pilih Tanggal Presensi
            </label>
            <input
              id="live-date"
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              disabled={isPending}
              className="px-2.5 py-1 text-xs font-mono font-medium rounded border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
            />
            <button
              type="button"
              onClick={() => handleDateChange(todayWib)}
              disabled={selectedDate === todayWib || isPending}
              className={`min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded transition-colors focus-visible:outline-2 ${
                selectedDate === todayWib
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--foreground)] hover:bg-[var(--border)] disabled:opacity-40"
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleDateChange("2026-09-01")}
              disabled={selectedDate === "2026-09-01" || isPending}
              className={`min-h-[32px] px-2 py-1 text-xs font-semibold rounded transition-colors focus-visible:outline-2 ${
                selectedDate === "2026-09-01"
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--foreground)] hover:bg-[var(--border)]"
              }`}
            >
              Sep 2026
            </button>
          </div>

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

      {/* Prominent Historical Mode Banner */}
      {data.isHistorical && (
        <div
          role="status"
          className="p-3.5 rounded-md border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" aria-hidden="true" />
            <span>
              Menampilkan data historis: <strong className="font-mono">{data.dateStr}</strong>. Mode real-time dijeda.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleDateChange(todayWib)}
            className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
          >
            Kembali ke Hari Ini (Real-time)
          </button>
        </div>
      )}

      {/* Terminal Status Strip */}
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
                          : "text-slate-400"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          dev.isOnline ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {dev.name} ({dev.sn})
                      </span>
                    </span>

                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                        dev.isOnline
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                          : "bg-rose-500/15 border-rose-500/30 text-rose-400"
                      }`}
                    >
                      {dev.isOnline ? "Mesin Terhubung" : "Mesin Mati / Terputus"}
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

      {/* KPI Cards (Responsive from 375px: 1 col on mobile, 2 on sm, 5 on lg+) */}
      <section aria-label="Ringkasan Kehadiran Hari Ini">
        <div className="flex items-center justify-between pb-1">
          <h2 className="text-xs font-semibold text-[var(--muted)]">
            Statistik Presensi ({data.dateStr})
          </h2>
          {activeSegment !== "ALL" && (
            <button
              type="button"
              onClick={() => setActiveSegment("ALL")}
              className="text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              Hapus Filter Segmentasi
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-1.5">
          {statCards.map((card) => {
            const isSelected = activeSegment === card.segment;
            return (
              <button
                type="button"
                key={card.segment}
                onClick={() => handleKpiClick(card.segment)}
                aria-pressed={isSelected}
                className={`p-4 rounded-md border text-left transition-all focus-visible:outline-2 cursor-pointer ${
                  isSelected
                    ? card.activeBorder + " " + card.bg
                    : card.border + " " + card.bg + " hover:border-[var(--brand)]"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
                  <span>{card.label}</span>
                  {isSelected && (
                    <span className="w-2 h-2 rounded-full bg-[var(--brand)]" aria-hidden="true" />
                  )}
                </div>
                <div className={`text-2xl font-bold tabular-numbers mt-2 ${card.color}`}>
                  {card.count}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Real-time Tap Ledger, Belum Masuk List, or Tidak Masuk List */}
      <section
        aria-label={
          activeSegment === "BELUM_MASUK"
            ? "Daftar Pegawai Belum Masuk"
            : activeSegment === "BELUM_TERJADWAL"
            ? "Daftar Pegawai Tidak Masuk"
            : id.live.recentTapsTitle
        }
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {activeSegment === "BELUM_MASUK"
                ? "Daftar Pegawai Belum Masuk"
                : activeSegment === "BELUM_TERJADWAL"
                ? "Daftar Pegawai Tidak Masuk"
                : id.live.recentTapsTitle}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {activeSegment === "BELUM_MASUK"
                ? `Pegawai aktif yang belum melakukan tap pada tanggal ${data.dateStr}. Klik Ubah Status untuk menandai Sakit, Izin, atau Libur.`
                : activeSegment === "BELUM_TERJADWAL"
                ? `Pegawai yang ditandai Sakit, Izin, atau Libur pada tanggal ${data.dateStr}.`
                : data.isHistorical
                ? `Rekaman tap pada tanggal ${data.dateStr}.`
                : id.live.recentTapsSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeSegment !== "ALL" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                <span>
                  Filter:{" "}
                  {activeSegment === "BELUM_TERJADWAL"
                    ? "TIDAK MASUK"
                    : activeSegment.replace("_", " ")}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSegment("ALL")}
                  className="hover:opacity-75 focus-visible:outline-hidden"
                  aria-label="Hapus filter"
                >
                  ×
                </button>
              </span>
            )}
            <span className="text-xs text-[var(--muted)] tabular-numbers">
              {activeSegment === "BELUM_MASUK"
                ? `${data.belumMasukEmployees.length} pegawai`
                : activeSegment === "BELUM_TERJADWAL"
                ? `${data.tidakMasukEmployees.length} pegawai`
                : `${filteredTaps.length} rekaman`}
            </span>
            <span className="text-xs font-mono text-[var(--muted)]">[REAL DATA]</span>
          </div>
        </div>

        {declareFeedback && (
          <div
            role="status"
            className="mx-5 mt-4 p-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 text-xs font-medium flex items-center justify-between gap-2"
          >
            <span>{declareFeedback}</span>
            <button
              type="button"
              onClick={() => setDeclareFeedback(null)}
              className="opacity-70 hover:opacity-100 px-1"
              aria-label="Tutup notifikasi"
            >
              ✕
            </button>
          </div>
        )}

        {activeSegment === "BELUM_MASUK" ? (
          data.belumMasukEmployees.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Semua Pegawai Terjadwal Sudah Masuk atau Sudah Bertanda Status
              </h3>
              <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
                Tidak ada pegawai yang tersisa di daftar Belum Masuk untuk tanggal {data.dateStr}.
              </p>
              <button
                type="button"
                onClick={() => setActiveSegment("ALL")}
                className="mt-3 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Kembali ke Rekaman Tap
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-3 py-2.5 w-10 text-center">
                      Foto
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Nomor Induk
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Departemen
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      {canMutate ? "Tandai Status Hari Ini" : "Status"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.belumMasukEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[var(--border)]/40 transition-colors">
                      <td className="px-3 py-2 text-center">
                        <EmployeeAvatar
                          employeeId={emp.id}
                          name={emp.name}
                          photoPath={emp.photoPath}
                          photoUpdatedAt={emp.photoUpdatedAt}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-[var(--muted)]">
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
                      <td className="px-3 py-2 text-[var(--muted)]">
                        {emp.departmentName}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canMutate ? (
                          <button
                            type="button"
                            onClick={() => openDeclareModal(emp, "IZIN")}
                            className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-md text-[11px] font-semibold border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--brand)] hover:text-[var(--brand)] transition-colors cursor-pointer focus-visible:outline-2"
                          >
                            <svg className="w-3.5 h-3.5 text-[var(--muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                            <span>Ubah Status</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Belum Masuk
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeSegment === "BELUM_TERJADWAL" ? (
          data.tidakMasukEmployees.length === 0 ? (
            <div className="py-16 px-4 text-center">
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Tidak Ada Pegawai di Daftar Tidak Masuk
              </h3>
              <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
                Belum ada pegawai yang ditandai Sakit, Izin, atau Libur untuk tanggal {data.dateStr}.
              </p>
              <button
                type="button"
                onClick={() => setActiveSegment("ALL")}
                className="mt-3 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Kembali ke Rekaman Tap
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                    <th scope="col" className="px-3 py-2.5 w-10 text-center">
                      Foto
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-mono">
                      Nomor Induk
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Nama Pegawai
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Departemen
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Status
                    </th>
                    {canMutate && (
                      <th scope="col" className="px-3 py-2.5 text-right">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.tidakMasukEmployees.map((emp) => {
                    const badgeClass =
                      emp.statusTone === "purple"
                        ? "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
                        : emp.statusTone === "sky"
                        ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                        : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300";

                    const defaultModalType: "SAKIT" | "IZIN" | "LIBUR" =
                      emp.statusLabel === "Sakit"
                        ? "SAKIT"
                        : emp.statusLabel === "Izin"
                        ? "IZIN"
                        : "LIBUR";

                    return (
                      <tr key={emp.id} className="hover:bg-[var(--border)]/40 transition-colors">
                        <td className="px-3 py-2 text-center">
                          <EmployeeAvatar
                            employeeId={emp.id}
                            name={emp.name}
                            photoPath={emp.photoPath}
                            photoUpdatedAt={emp.photoUpdatedAt}
                            size="sm"
                          />
                        </td>
                        <td className="px-3 py-2 font-mono text-[var(--muted)]">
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
                        <td className="px-3 py-2 text-[var(--muted)]">
                          {emp.departmentName}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${badgeClass}`}
                          >
                            {emp.statusLabel}
                          </span>
                        </td>
                        {canMutate && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => openDeclareModal(emp, defaultModalType)}
                              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-md text-[11px] font-semibold border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--brand)] hover:text-[var(--brand)] transition-colors cursor-pointer"
                            >
                              Ubah Status
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredTaps.length === 0 ? (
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
              {activeSegment !== "ALL" ? "Tidak Ada Rekaman di Segment Ini" : id.live.emptyTaps}
            </h3>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto mt-1">
              {activeSegment !== "ALL"
                ? "Tidak ada rekaman tap yang sesuai dengan filter segmentasi yang dipilih."
                : id.live.emptyTapsHint}
            </p>
            {activeSegment !== "ALL" && (
              <button
                type="button"
                onClick={() => setActiveSegment("ALL")}
                className="mt-3 text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Tampilkan Semua Rekaman
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-3 py-2.5 w-10 text-center">
                    Foto
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-mono">
                    Waktu (WIB)
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-mono">
                    Nomor Induk
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Nama Pegawai
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredTaps.map((tap) => {
                  const isNew = newTapIds.has(tap.id);
                  let chipToneClasses =
                    "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300";
                  if (tap.statusChip?.tone === "emerald") {
                    chipToneClasses =
                      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
                  } else if (tap.statusChip?.tone === "amber") {
                    chipToneClasses =
                      "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
                  } else if (tap.statusChip?.tone === "blue") {
                    chipToneClasses =
                      "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300";
                  }

                  return (
                    <tr
                      key={tap.id}
                      className={`hover:bg-[var(--border)]/40 motion-safe:transition-colors motion-safe:duration-500 ${
                        isNew
                          ? "bg-emerald-100/60 dark:bg-emerald-950/50"
                          : ""
                      }`}
                    >
                      <td className="px-3 py-2 text-center">
                        <EmployeeAvatar
                          employeeId={tap.employeeId || ""}
                          name={tap.employeeName}
                          photoPath={tap.photoPath}
                          photoUpdatedAt={tap.photoUpdatedAt}
                          size="sm"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-[var(--foreground)]">
                        {tap.timeFormatted}
                      </td>
                      <td className="px-3 py-2 font-mono text-[var(--muted)]">
                        {tap.employeeNo || tap.pin}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[var(--foreground)]">
                        {tap.employeeId ? (
                          <Link
                            href={`/employees/${tap.employeeId}`}
                            className="hover:underline focus-visible:outline-2"
                          >
                            {tap.employeeName}
                          </Link>
                        ) : (
                          tap.employeeName
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${chipToneClasses}`}
                        >
                          {tap.statusChip?.label || tap.punchType}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Quick Declare Status Modal (Sakit / Izin / Libur) */}
      {declareModal.isOpen && declareModal.employee && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-declare-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div>
                <h3 id="quick-declare-title" className="text-sm font-bold text-[var(--foreground)]">
                  Tandai Status Kehadiran
                </h3>
                <p className="text-[var(--muted)] mt-0.5">
                  {declareModal.employee.name} ({data.dateStr})
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDeclareModal({ isOpen: false, employee: null, statusType: "IZIN", reason: "" })
                }
                disabled={declareLoading}
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--foreground)]"
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            {declareError && (
              <div
                role="alert"
                className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 font-medium"
              >
                {declareError}
              </div>
            )}

            <form onSubmit={handleConfirmDeclare} className="space-y-4">
              <div className="space-y-2">
                <label className="block font-semibold text-[var(--foreground)]">
                  Pilih Kategori:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDeclareModal((prev) => ({ ...prev, statusType: "SAKIT" }))
                    }
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      declareModal.statusType === "SAKIT"
                        ? "border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200 ring-2 ring-purple-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">🩺</div>
                    Sakit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeclareModal((prev) => ({ ...prev, statusType: "IZIN" }))
                    }
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      declareModal.statusType === "IZIN"
                        ? "border-sky-600 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200 ring-2 ring-sky-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">📝</div>
                    Izin
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeclareModal((prev) => ({ ...prev, statusType: "LIBUR" }))
                    }
                    className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                      declareModal.statusType === "LIBUR"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 ring-2 ring-emerald-500"
                        : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                    }`}
                  >
                    <div className="text-base mb-0.5">🗓️</div>
                    Libur
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="quick-declare-reason"
                  className="block font-semibold text-[var(--foreground)] mb-1"
                >
                  Keterangan / Alasan (Opsional):
                </label>
                <input
                  id="quick-declare-reason"
                  type="text"
                  value={declareModal.reason}
                  onChange={(e) =>
                    setDeclareModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  placeholder="Misal: Surat dokter, urusan keluarga, libur shift sales..."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() =>
                    setDeclareModal({ isOpen: false, employee: null, statusType: "IZIN", reason: "" })
                  }
                  disabled={declareLoading}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={declareLoading}
                  className="min-h-[38px] px-4 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {declareLoading ? "Menyimpan..." : "Simpan Status"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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

      {/* Responsive skeleton: 1 at 375px, 2 at sm, 5 at lg */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 bg-[var(--border)] rounded-md" />
        ))}
      </div>

      <div className="h-64 bg-[var(--border)] rounded-md" />
    </div>
  );
}
