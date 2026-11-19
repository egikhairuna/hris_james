"use client";

import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { id } from "@/lib/i18n/id";

interface HeaderProps {
  onMenuToggle: () => void;
}

export function Header({ onMenuToggle }: HeaderProps) {
  const [todayFormatted, setTodayFormatted] = useState("Memuat tanggal...");

  useEffect(() => {
    try {
      const formatted = new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date());
      setTodayFormatted(formatted);
    } catch {
      setTodayFormatted(new Date().toLocaleDateString("id-ID"));
    }
  }, []);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 md:px-8 border-b border-[var(--border)] bg-[var(--card-bg)]">
      {/* Mobile Menu Trigger & Today Date */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Buka navigasi menu"
          aria-controls="app-sidebar"
          className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--background)] focus-visible:outline-2"
        >
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div>
          <div className="text-xs text-[var(--muted)] hidden sm:block">Hari Ini (WIB)</div>
          <div className="text-sm font-semibold text-[var(--foreground)]">{todayFormatted}</div>
        </div>
      </div>

      {/* Right Controls: Status & Theme */}
      <div className="flex items-center gap-3">
        {/* SSE Connection State Indicator */}
        <div
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
          title="Koneksi SSE Real-time"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
          <span>Real-time Aktif</span>
        </div>

        {/* User Role Badge */}
        <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[var(--border)]">
          <div className="w-7 h-7 rounded-full bg-[var(--brand)] text-white text-xs font-bold flex items-center justify-center" aria-hidden="true">
            AD
          </div>
          <div className="text-xs">
            <div className="font-semibold text-[var(--foreground)]">Admin HR</div>
            <div className="text-[var(--muted)]">{id.roles.ADMIN}</div>
          </div>
        </div>

        {/* Theme Toggle */}
        <ThemeToggle />
      </div>
    </header>
  );
}
