"use client";

import { useState } from "react";
import { id } from "@/lib/i18n/id";

export interface IngestErrorItem {
  id: string;
  sn: string | null;
  rawLine: string;
  errorType: string;
  message: string;
  occurredAt: string | Date;
}

export function IngestErrorViewer({ errors }: { errors: IngestErrorItem[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          {id.device.ingestErrors}
        </h2>
        {errors.length > 0 && (
          <span className="px-2 py-0.5 text-xs font-semibold rounded bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200">
            {errors.length} error
          </span>
        )}
      </div>

      {errors.length === 0 ? (
        <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {id.device.ingestErrorsEmpty}
          </p>
          <p className="text-xs text-[var(--muted)] mt-1 max-w-sm mx-auto">
            Semua baris ketukan data diproses tanpa kegagalan parsing atau format.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {errors.map((err) => {
            const isExpanded = expandedId === err.id;
            const dateStr =
              typeof err.occurredAt === "string"
                ? err.occurredAt
                : err.occurredAt.toISOString();
            const dateObj = new Date(dateStr);
            const formattedTime = dateObj.toLocaleTimeString("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: false,
            });
            const formattedDate = dateObj.toLocaleDateString("id-ID", {
              timeZone: "Asia/Jakarta",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            });

            return (
              <div
                key={err.id}
                className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : err.id)}
                  aria-expanded={isExpanded}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[var(--background)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200">
                      {err.errorType}
                    </span>
                    <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                      {err.message}
                    </span>
                    {err.sn && (
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--border)] text-[var(--muted)]">
                        SN: {err.sn}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-numbers shrink-0">
                    <span>
                      {formattedDate} {formattedTime}
                    </span>
                    <svg
                      className={`w-4 h-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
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

                {isExpanded && (
                  <div className="border-t border-[var(--border)] p-4 space-y-2 bg-[var(--background)] text-xs font-mono">
                    <span className="font-semibold text-[var(--foreground)] uppercase text-[10px] tracking-wider block">
                      Baris Mentah:
                    </span>
                    <pre className="p-2.5 rounded bg-[var(--card-bg)] border border-[var(--border)] overflow-x-auto text-[var(--foreground)] whitespace-pre-wrap">
                      {err.rawLine}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
