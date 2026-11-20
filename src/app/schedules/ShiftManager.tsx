"use client";

import { useState, useTransition } from "react";
import { id } from "@/lib/i18n/id";
import { saveShift } from "./actions";

export interface ShiftItem {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  workMinutes: number;
  graceMinutes: number;
  breakMinutes: number;
  crossesMidnight: boolean;
  color: string;
}

function ShiftFormModal({
  shift,
  onClose,
}: {
  shift?: ShiftItem | null;
  onClose: () => void;
}) {
  const [code, setCode] = useState(shift?.code || "");
  const [name, setName] = useState(shift?.name || "");
  const [startTime, setStartTime] = useState(shift?.startTime || "09:00");
  const [endTime, setEndTime] = useState(shift?.endTime || "18:00");
  const [workMinutes, setWorkMinutes] = useState(shift?.workMinutes || 540);
  const [graceMinutes, setGraceMinutes] = useState(shift?.graceMinutes || 0);
  const [crossesMidnight, setCrossesMidnight] = useState(
    shift?.crossesMidnight || false
  );
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveShift({
        id: shift?.id,
        code,
        name,
        startTime,
        endTime,
        workMinutes: Number(workMinutes),
        graceMinutes: Number(graceMinutes),
        crossesMidnight,
      });

      if (res.success) {
        setFeedback(id.schedules.saveShiftSuccess);
        setTimeout(onClose, 800);
      } else {
        setFeedback(res.error || "Gagal menyimpan");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-md p-6 space-y-4 shadow-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-modal-title"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
          <h3
            id="shift-modal-title"
            className="text-base font-semibold text-[var(--foreground)]"
          >
            {shift ? id.schedules.editShift : id.schedules.addShift}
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="shift-code"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.shiftCode}
              </label>
              <input
                id="shift-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={Boolean(shift?.id)}
                required
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] disabled:opacity-50"
              />
            </div>
            <div>
              <label
                htmlFor="shift-name"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.shiftName}
              </label>
              <input
                id="shift-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="shift-start"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.startTime}
              </label>
              <input
                id="shift-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="shift-end"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.endTime}
              </label>
              <input
                id="shift-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="shift-duration"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.workDuration} ({id.schedules.minutes})
              </label>
              <input
                id="shift-duration"
                type="number"
                value={workMinutes}
                onChange={(e) => setWorkMinutes(Number(e.target.value))}
                required
                min={1}
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="shift-grace"
                className="block text-xs font-medium text-[var(--muted)] mb-1"
              >
                {id.schedules.graceMinutes} ({id.schedules.minutes})
              </label>
              <input
                id="shift-grace"
                type="number"
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
                min={0}
                className="w-full px-3 py-2 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] font-mono"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="shift-midnight"
              type="checkbox"
              checked={crossesMidnight}
              onChange={(e) => setCrossesMidnight(e.target.checked)}
              className="rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
            />
            <label
              htmlFor="shift-midnight"
              className="text-xs text-[var(--foreground)] cursor-pointer"
            >
              {id.schedules.crossesMidnight}
            </label>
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
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? id.states.loading : id.actions.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ShiftManager({ shifts }: { shifts: ShiftItem[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftItem | null>(null);

  function handleEdit(s: ShiftItem) {
    setEditingShift(s);
    setModalOpen(true);
  }

  function handleAdd() {
    setEditingShift(null);
    setModalOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          {id.schedules.shiftList}
        </h2>
        <button
          type="button"
          onClick={handleAdd}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90"
        >
          {id.schedules.addShift}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {shifts.map((s) => (
          <div
            key={s.id}
            className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-[var(--brand)] text-white font-bold text-xs flex items-center justify-center">
                  {s.code}
                </span>
                <span className="font-semibold text-sm text-[var(--foreground)]">
                  {s.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleEdit(s)}
                className="text-xs text-[var(--brand)] hover:underline font-medium"
              >
                {id.schedules.editShift}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-[var(--muted)] pt-1 border-t border-[var(--border)]">
              <div>
                <span>{id.schedules.startTime}:</span>
                <span className="ml-1 font-mono font-medium text-[var(--foreground)]">
                  {s.startTime}
                </span>
              </div>
              <div>
                <span>{id.schedules.endTime}:</span>
                <span className="ml-1 font-mono font-medium text-[var(--foreground)]">
                  {s.endTime}
                </span>
              </div>
              <div>
                <span>Durasi:</span>
                <span className="ml-1 font-medium text-[var(--foreground)]">
                  {s.workMinutes} m ({Math.floor(s.workMinutes / 60)}j)
                </span>
              </div>
              <div>
                <span>Toleransi:</span>
                <span className="ml-1 font-medium text-[var(--foreground)]">
                  {s.graceMinutes} m
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <ShiftFormModal
          shift={editingShift}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
