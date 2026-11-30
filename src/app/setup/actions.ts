"use server";

// Setup Server Action for Initial Administrator Creation
// Governing Rule: R-02 (no em dashes)

import crypto from "crypto";
import { prisma } from "@/lib/db";
import { hash } from "@node-rs/argon2";
import { UserRole } from "@prisma/client";
import { validatePasswordStrength } from "@/lib/password-policy";

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function setupInitialAdmin(data: {
  name: string;
  email: string;
  password: string;
  setupToken?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const expectedToken = process.env.SETUP_TOKEN?.trim() || "";
    if (process.env.NODE_ENV === "production" && !expectedToken) {
      return {
        success: false,
        error: "Halaman inisialisasi dinonaktifkan di produksi. Gunakan CLI create-admin.",
      };
    }

    if (expectedToken) {
      const providedToken = (data.setupToken || "").trim();
      if (!providedToken || !safeTokenMatch(providedToken, expectedToken)) {
        return {
          success: false,
          error: "Token inisialisasi tidak valid.",
        };
      }
    }

    const trimmedName = data.name.trim();
    const trimmedEmail = data.email.trim().toLowerCase();

    if (!trimmedName) {
      return { success: false, error: "Nama lengkap tidak boleh kosong" };
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return { success: false, error: "Format email tidak valid" };
    }

    const pwCheck = validatePasswordStrength(data.password);
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error || "Kata sandi tidak memenuhi syarat keamanan." };
    }

    const hashedPassword = await hash(data.password);

    const created = await prisma.$transaction(async (tx) => {
      // Advisory lock prevents concurrent first-admin race conditions
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(74829101)`;

      const userCount = await tx.user.count();
      if (userCount > 0) {
        return false;
      }

      const newUser = await tx.user.create({
        data: {
          name: trimmedName,
          email: trimmedEmail,
          role: UserRole.ADMIN,
          auditLogs: {
            create: {
              action: "SETUP_FIRST_ADMIN",
              entityType: "User",
              details: { name: trimmedName, email: trimmedEmail, role: "ADMIN" },
            },
          },
        },
      });

      await tx.account.create({
        data: {
          userId: newUser.id,
          providerId: "credential",
          accountId: newUser.id,
          password: hashedPassword,
        },
      });

      return true;
    });

    if (!created) {
      return {
        success: false,
        error: "Inisialisasi sistem telah selesai. Administrator sudah terdaftar sebelumnya.",
      };
    }

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menginisialisasi administrator";
    return { success: false, error: msg };
  }
}
