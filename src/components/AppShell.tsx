"use client";

import { Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { PendingDeviceBanner } from "./PendingDeviceBanner";

function AppShellInner({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pathname = usePathname();

  const isAuthRoute =
    pathname === "/login" ||
    pathname === "/setup" ||
    pathname?.startsWith("/login/") ||
    pathname?.startsWith("/setup/");

  if (isAuthRoute) {
    return <main className="min-h-screen bg-[var(--background)]">{children}</main>;
  }

  return (
    <div className="min-h-screen bg-[var(--background)] flex">
      {/* Sidebar Navigation wrapped in Suspense for PPR usePathname streaming */}
      <Suspense fallback={<aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[var(--card-bg)] border-r border-[var(--border)]" />}>
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </Suspense>

      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        <Header onMenuToggle={() => setSidebarOpen(!sidebarOpen)} />
        <PendingDeviceBanner />
        <main className="flex-1 p-4 md:p-6 w-full">
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[var(--background)]">{children}</main>}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
