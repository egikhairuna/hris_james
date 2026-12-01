"use client";

import { useEffect, useState } from "react";

interface ThemeToggleProps {
  variant?: "default" | "sidebar";
}

function readStoredTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  try {
    return localStorage.getItem("absensi-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function ThemeToggle({ variant = "default" }: ThemeToggleProps) {
  const [theme, setTheme] = useState<"light" | "dark">(readStoredTheme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    const syncTheme = () => setTheme(readStoredTheme());
    window.addEventListener("absensi-theme-change", syncTheme);
    window.addEventListener("storage", syncTheme);
    return () => {
      window.removeEventListener("absensi-theme-change", syncTheme);
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      localStorage.setItem("absensi-theme", next);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    document.documentElement.classList.toggle("dark", next === "dark");
    window.dispatchEvent(new Event("absensi-theme-change"));
  };

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        className="w-full inline-flex items-center justify-between min-h-[44px] px-3 py-2 text-xs font-medium rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/10 active:bg-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-white"
      >
        <span className="inline-flex items-center gap-2">
          {theme === "light" ? (
            <svg className="w-4 h-4 text-amber-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          ) : (
            <svg className="w-4 h-4 text-amber-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 9h-1m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          )}
          <span>Appearance</span>
        </span>
        <span className="text-[11px] font-semibold text-blue-100">
          {theme === "light" ? "Dark Mode" : "Light Mode"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Ganti ke mode ${theme === "light" ? "gelap" : "terang"}`}
      title={`Ganti ke mode ${theme === "light" ? "gelap" : "terang"}`}
      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-2.5 py-1.5 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
    >
      <span className="sr-only">Tema: {theme === "light" ? "Terang" : "Gelap"}</span>
      {theme === "light" ? (
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <svg className="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
          <span className="hidden sm:inline">Gelap</span>
        </span>
      ) : (
        <span className="flex items-center gap-1.5" aria-hidden="true">
          <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 9h-1m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <span className="hidden sm:inline">Terang</span>
        </span>
      )}
    </button>
  );
}
