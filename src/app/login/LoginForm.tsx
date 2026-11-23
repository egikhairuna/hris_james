"use client";

// Login Form Component
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import {
  checkLoginAttempt,
  recordLoginAttemptFailure,
  recordLoginAttemptSuccess,
} from "./actions";

interface LoginFormProps {
  callbackUrl?: string;
  setupSuccess?: boolean;
}

export function LoginForm({ callbackUrl = "/", setupSuccess = false }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Silakan masukkan email dan kata sandi.");
      return;
    }

    startTransition(async () => {
      // 1. Check rate limit
      const rateCheck = await checkLoginAttempt(trimmedEmail);
      if (!rateCheck.allowed) {
        setError(rateCheck.error || "Terlalu banyak percobaan masuk yang gagal. Silakan coba lagi nanti.");
        return;
      }

      // 2. Perform authentication via Better Auth
      try {
        const { error: authError } = await authClient.signIn.email({
          email: trimmedEmail,
          password,
        });

        if (authError) {
          await recordLoginAttemptFailure(trimmedEmail);
          setError("Email atau kata sandi tidak valid.");
          return;
        }

        // 3. Reset rate limit on success
        await recordLoginAttemptSuccess(trimmedEmail);

        // 4. Redirect to destination
        const destination = callbackUrl.startsWith("/") ? callbackUrl : "/";
        router.push(destination);
        router.refresh();
      } catch {
        await recordLoginAttemptFailure(trimmedEmail);
        setError("Email atau kata sandi tidak valid.");
      }
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--background)]">
      <div className="w-full max-w-sm bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-sm p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="inline-block px-3 py-1 rounded bg-[var(--brand)] text-white text-xs font-bold uppercase tracking-wider mb-2">
            Absensi
          </div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            Masuk ke Sistem
          </h1>
          <p className="text-xs text-[var(--muted)] mt-1">
            Gunakan akun administrator atau staf untuk melanjutkan.
          </p>
        </div>

        {setupSuccess && (
          <div
            role="status"
            className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded text-xs"
          >
            Administrator berhasil dibuat. Silakan masuk menggunakan akun baru Anda.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-300 rounded text-xs"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Alamat Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@perusahaan.co.id"
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] placeholder-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full mt-2 py-2.5 px-4 bg-[var(--brand)] hover:opacity-90 text-white text-sm font-semibold rounded transition-opacity disabled:opacity-50"
          >
            {isPending ? "Memeriksa kredensial..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
