"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";
import { id } from "@/lib/i18n/id";
import { authClient, useCurrentUser } from "@/lib/auth-client";

interface HeaderProps {
  onMenuToggle: () => void;
}

const emptySubscribe = () => () => {};

function getFormattedWibDate(): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(new Date());
  } catch {
    return new Date().toLocaleDateString("id-ID");
  }
}

export function Header({ onMenuToggle }: HeaderProps) {
  const router = useRouter();
  const { user, role: userRole } = useCurrentUser();
  const todayFormatted = useSyncExternalStore(
    emptySubscribe,
    getFormattedWibDate,
    () => "Memuat tanggal..."
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } catch {
      setIsLoggingOut(false);
    }
  };

  const userName = user?.name || "Memuat akun...";
  const roleLabel = id.roles[userRole] || userRole;

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "AD";

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 md:px-6 border-b border-[var(--border)] bg-[var(--card-bg)]">
      {/* Mobile Left: Brand Logo matching Sidebar */}
      <Link
        href="/"
        className="flex md:hidden items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[var(--brand)] rounded"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icon-james.svg"
          alt="Logo HRIS"
          className="w-8 h-8 object-contain dark:brightness-0 dark:invert shrink-0"
        />
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-base text-[var(--foreground)] tracking-wide leading-none">
              HRIS
            </span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full border border-[var(--border)] text-[var(--muted)] font-mono font-medium leading-tight">
              v1.0.0
            </span>
          </div>
          <span className="text-[11px] text-[var(--muted)] leading-tight mt-0.5 tracking-tight truncate">
            Human Resource Information System
          </span>
        </div>
      </Link>

      {/* Mobile Right: Hamburger Menu Button */}
      <button
        type="button"
        onClick={onMenuToggle}
        aria-label="Open navigation menu"
        aria-controls="app-sidebar"
        className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-md text-[var(--foreground)] hover:bg-[var(--background)] active:bg-[var(--border)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] shrink-0"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Desktop Left: Date */}
      <div className="hidden md:flex items-center gap-3">
        <div>
          <div className="text-xs text-[var(--muted)]">Hari Ini (WIB)</div>
          <div className="text-sm font-semibold text-[var(--foreground)]">{todayFormatted}</div>
        </div>
      </div>

      {/* Desktop Right: Status, User Profile, Logout, Theme Toggle */}
      <div className="hidden md:flex items-center gap-3">
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
          title="Koneksi stream browser ke server web aktif"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
          <span>Server Web Aktif</span>
        </div>

        <div className="flex items-center gap-2 pl-2 border-l border-[var(--border)]">
          <div
            className="w-7 h-7 rounded-full bg-[var(--brand)] text-white text-xs font-bold flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            {initials}
          </div>
          <div className="text-xs">
            <div className="font-semibold text-[var(--foreground)] max-w-[140px] truncate" title={userName}>
              {userName}
            </div>
            <div className="text-[var(--muted)]">{roleLabel}</div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label="Keluar dari sesi akun"
            title="Keluar dari sesi akun"
            className="ml-1 inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-1.5 rounded text-[var(--muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 focus-visible:outline-2 focus-visible:outline-[var(--brand)] transition-colors disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            <span className="sr-only">Keluar</span>
          </button>
        </div>

        <ThemeToggle />
      </div>
    </header>
  );
}
