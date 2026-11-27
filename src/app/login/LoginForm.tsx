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
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#16325B]">
      <div className="w-full max-w-sm bg-[#0E203B]/95 backdrop-blur-md border border-white/15 rounded-xl shadow-2xl p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-2.5 mb-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-james.svg"
              alt="Logo HRIS"
              className="w-9 h-9 object-contain brightness-0 invert shrink-0"
            />
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg text-white tracking-wide leading-none">
                  HRIS
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full border border-white/30 text-white/90 font-mono font-medium leading-tight">
                  v1.0.0
                </span>
              </div>
              <span className="text-[11px] text-blue-200/80 leading-tight mt-0.5 tracking-tight whitespace-nowrap">
                Human Resource Information System
              </span>
            </div>
          </div>
          <h1 className="text-base font-semibold text-white tracking-tight mt-2">
            Masuk ke Sistem
          </h1>
          <p className="text-xs text-blue-200/70 mt-0.5">
            Gunakan akun administrator atau staf untuk melanjutkan.
          </p>
        </div>

        {setupSuccess && (
          <div
            role="status"
            className="mb-4 p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded text-xs"
          >
            Administrator berhasil dibuat. Silakan masuk menggunakan akun baru Anda.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded text-xs"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-blue-100 mb-1"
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
              className="w-full px-3 py-2 text-sm bg-[#162A48] border border-white/15 rounded-md text-white placeholder-blue-200/40 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-blue-100 mb-1"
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
              className="w-full px-3 py-2 text-sm bg-[#162A48] border border-white/15 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full mt-2 py-2.5 px-4 bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0A192F] text-sm font-bold rounded-md transition-colors shadow-md disabled:opacity-50 cursor-pointer"
          >
            {isPending ? "Memeriksa kredensial..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
