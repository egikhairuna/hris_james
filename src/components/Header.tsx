"use client";

import Link from "next/link";

interface HeaderProps {
  onMenuToggle: () => void;
}

export function Header({ onMenuToggle }: HeaderProps) {
  return (
    <header className="md:hidden sticky top-0 z-30 flex items-center justify-between h-16 px-4 border-b border-[var(--border)] bg-[var(--card-bg)]">
      {/* Mobile Left: Brand Logo matching Sidebar */}
      <Link
        href="/"
        className="flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[var(--brand)] rounded"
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
        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-md text-[var(--foreground)] hover:bg-[var(--background)] active:bg-[var(--border)] focus-visible:outline-2 focus-visible:outline-[var(--brand)] shrink-0"
      >
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
    </header>
  );
}
