"use client";

import { useState } from "react";
import { id } from "@/lib/i18n/id";

export interface RawRequestItem {
  id: string;
  sn: string | null;
  method: string;
  path: string;
  query: unknown;
  headers: unknown;
  rawBody: string | null;
  sourceIp: string;
  receivedAt: string | Date;
}

export function RawRequestViewer({
  requests,
  availableSns,
}: {
  requests: RawRequestItem[];
  availableSns: string[];
}) {
  const [selectedSn, setSelectedSn] = useState<string>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered =
    selectedSn === "ALL"
      ? requests
      : requests.filter((r) => r.sn === selectedSn);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          {id.device.rawRequestViewer}
        </h2>
        {availableSns.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--muted)]">{id.device.serialNumber}:</span>
            <select
              value={selectedSn}
              onChange={(e) => setSelectedSn(e.target.value)}
              className="px-2.5 py-1.5 border border-[var(--border)] rounded-md bg-[var(--background)] text-[var(--foreground)] text-xs focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
            >
              <option value="ALL">Semua ({requests.length})</option>
              {availableSns.map((sn) => (
                <option key={sn} value={sn}>
                  {sn}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-center">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {id.device.rawRequestEmpty}
          </p>
          <p className="text-xs text-[var(--muted)] mt-1 max-w-sm mx-auto">
            Setiap request HTTP ke /iclock/* akan tercatat di sini secara otomatis.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((req) => {
            const isExpanded = expandedId === req.id;
            const dateStr =
              typeof req.receivedAt === "string"
                ? req.receivedAt
                : req.receivedAt.toISOString();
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
                key={req.id}
                className="border border-[var(--border)] rounded-md bg-[var(--card-bg)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : req.id)}
                  aria-expanded={isExpanded}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[var(--background)] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded ${
                        req.method === "POST"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200"
                          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                      }`}
                    >
                      {req.method}
                    </span>
                    <span className="text-xs font-mono font-medium text-[var(--foreground)] truncate">
                      {req.path}
                    </span>
                    {req.sn && (
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[var(--border)] text-[var(--muted)]">
                        SN: {req.sn}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-numbers shrink-0">
                    <span className="font-mono hidden sm:inline">{req.sourceIp}</span>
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
                  <div className="border-t border-[var(--border)] p-4 space-y-3 bg-[var(--background)] text-xs font-mono">
                    {/* Query string */}
                    <div>
                      <span className="font-semibold text-[var(--foreground)] uppercase text-[10px] tracking-wider block mb-1">
                        {id.device.query}:
                      </span>
                      <pre className="p-2.5 rounded bg-[var(--card-bg)] border border-[var(--border)] overflow-x-auto text-[var(--foreground)] whitespace-pre-wrap">
                        {req.query && Object.keys(req.query as object).length > 0
                          ? JSON.stringify(req.query, null, 2)
                          : "{}"}
                      </pre>
                    </div>

                    {/* Headers */}
                    <div>
                      <span className="font-semibold text-[var(--foreground)] uppercase text-[10px] tracking-wider block mb-1">
                        {id.device.headers}:
                      </span>
                      <pre className="p-2.5 rounded bg-[var(--card-bg)] border border-[var(--border)] overflow-x-auto text-[var(--foreground)] max-h-36 overflow-y-auto whitespace-pre-wrap">
                        {req.headers && Object.keys(req.headers as object).length > 0
                          ? JSON.stringify(req.headers, null, 2)
                          : "{}"}
                      </pre>
                    </div>

                    {/* Raw Body */}
                    <div>
                      <span className="font-semibold text-[var(--foreground)] uppercase text-[10px] tracking-wider block mb-1">
                        {id.device.rawBody}:
                      </span>
                      <pre className="p-2.5 rounded bg-[var(--card-bg)] border border-[var(--border)] overflow-x-auto text-[var(--foreground)] max-h-48 overflow-y-auto whitespace-pre-wrap">
                        {req.rawBody || id.device.noBody}
                      </pre>
                    </div>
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
