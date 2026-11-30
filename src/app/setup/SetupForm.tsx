"use client";

// Initial Administrator Setup Form
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setupInitialAdmin } from "./actions";

export function SetupForm({ requiresToken = false }: { requiresToken?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    if (password.length < 12) {
      setError("Kata sandi minimal 12 karakter.");
      return;
    }

    startTransition(async () => {
      const res = await setupInitialAdmin({
        name,
        email,
        password,
        setupToken: requiresToken ? setupToken : undefined,
      });

      if (res.success) {
        router.push("/login?setup=success");
      } else {
        setError(res.error || "Gagal menginisialisasi administrator.");
      }
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--background)]">
      <div className="w-full max-w-md bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-sm p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="inline-block px-2.5 py-1 rounded bg-[var(--brand)] text-white text-xs font-bold uppercase tracking-wider mb-2">
            Inisialisasi Pertama
          </div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            Absensi HRIS
          </h1>
          <p className="text-xs text-[var(--muted)] mt-1">
            Buat akun Administrator pertama untuk mengelola sistem.
          </p>
        </div>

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
              htmlFor="admin-name"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Nama Lengkap
            </label>
            <input
              id="admin-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Administrator Utama"
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] placeholder-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          <div>
            <label
              htmlFor="admin-email"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Alamat Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@perusahaan.co.id"
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] placeholder-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          {requiresToken && (
            <div>
              <label
                htmlFor="setup-token"
                className="block text-xs font-medium text-[var(--foreground)] mb-1"
              >
                Token Inisialisasi (SETUP_TOKEN)
              </label>
              <input
                id="setup-token"
                type="password"
                required
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                placeholder="Masukkan token dari konfigurasi server"
                className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] placeholder-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)] font-mono"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Kata Sandi (Minimal 12 karakter)
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-medium text-[var(--foreground)] mb-1"
            >
              Konfirmasi Kata Sandi
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              minLength={12}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] rounded text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full mt-2 py-2.5 px-4 bg-[var(--brand)] hover:opacity-90 text-white text-sm font-semibold rounded transition-opacity disabled:opacity-50"
          >
            {isPending ? "Menyimpan..." : "Daftarkan Administrator"}
          </button>
        </form>
      </div>
    </div>
  );
}
