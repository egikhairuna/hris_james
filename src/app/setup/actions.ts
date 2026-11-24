"use server";

// Setup Server Action for Initial Administrator Creation
// Governing Rule: R-02 (no em dashes)

import { prisma } from "@/lib/db";
import { hash } from "@node-rs/argon2";
import { UserRole } from "@prisma/client";

export async function setupInitialAdmin(data: {
  name: string;
  email: string;
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return {
        success: false,
        error: "Inisialisasi sistem telah selesai. Administrator sudah terdaftar sebelumnya.",
      };
    }

    const trimmedName = data.name.trim();
    const trimmedEmail = data.email.trim().toLowerCase();

    if (!trimmedName) {
      return { success: false, error: "Nama lengkap tidak boleh kosong" };
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return { success: false, error: "Format email tidak valid" };
    }
    if (!data.password || data.password.length < 8) {
      return { success: false, error: "Kata sandi minimal 8 karakter" };
    }

    const hashedPassword = await hash(data.password);

    const newUser = await prisma.user.create({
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

    await prisma.account.create({
      data: {
        userId: newUser.id,
        providerId: "credential",
        accountId: newUser.id,
        password: hashedPassword,
      },
    });

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Gagal menginisialisasi administrator";
    return { success: false, error: msg };
  }
}
