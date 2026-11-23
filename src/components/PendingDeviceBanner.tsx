"use client";

// Prominent Banner for Pending ADMS Terminals
// Governing Rule: R-02 (no em dashes)

import { useEffect, useState, useTransition } from "react";
import { getPendingDeviceBannerStatus, approveDevice } from "@/app/devices/actions";
import { useCurrentUser } from "@/lib/auth-client";

export function PendingDeviceBanner() {
  const { isAdmin } = useCurrentUser();
  const [pendingDevice, setPendingDevice] = useState<{
    id: string;
    sn: string;
    name: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    getPendingDeviceBannerStatus().then((res) => {
      if (mounted && res.hasPending && res.pendingDevice) {
        setPendingDevice(res.pendingDevice);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (!pendingDevice) {
    return null;
  }

  function handleApprove() {
    if (!pendingDevice) return;
    startTransition(async () => {
      const res = await approveDevice(pendingDevice.id);
      if (res.success) {
        setFeedback(`Perangkat ${pendingDevice.sn} berhasil disetujui.`);
        setTimeout(() => {
          setPendingDevice(null);
          setFeedback(null);
        }, 1500);
      } else {
        setFeedback(res.error || "Gagal menyetujui perangkat.");
      }
    });
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="bg-amber-500/15 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs font-medium flex flex-wrap items-center justify-between gap-3 shadow-sm"
    >
      <div className="flex items-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
        <span>
          <strong>Perangkat baru menunggu persetujuan:</strong> Terminal SN{" "}
          <code className="font-mono font-semibold px-1 py-0.5 bg-amber-500/20 rounded">
            {pendingDevice.sn}
          </code>{" "}
          ({pendingDevice.name}) terhubung dan membutuhkan persetujuan sebelum data diproses.
        </span>
      </div>

      <div className="flex items-center gap-2">
        {feedback ? (
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {feedback}
          </span>
        ) : isAdmin ? (
          <button
            type="button"
            disabled={isPending}
            onClick={handleApprove}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded shadow-sm focus-visible:outline-2 focus-visible:outline-amber-600 disabled:opacity-50"
          >
            {isPending ? "Memproses..." : "Setujui Sekarang"}
          </button>
        ) : (
          <span className="text-[var(--muted)]">Menunggu persetujuan Administrator</span>
        )}
      </div>
    </div>
  );
}
