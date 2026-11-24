// Bootstrap script to create initial admin user idempotently
// Governing Rule: R-02 (no em dashes)

import { PrismaClient, UserRole } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { hash } from "@node-rs/argon2";
import readline from "node:readline";

const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://absensi_user:absensi_password@localhost:5432/absensi_db?schema=public";

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log("=== Inisialisasi Akun Administrator Absensi ===");

  let email = process.env.ADMIN_EMAIL;
  let password = process.env.ADMIN_PASSWORD;
  let name = process.env.ADMIN_NAME || "Administrator HR";

  if (!email) {
    if (process.stdin.isTTY) {
      email = await askQuestion("Masukkan email administrator (default: admin@hris.local): ");
    }
    if (!email) {
      email = "admin@hris.local";
    }
  }

  if (!password) {
    if (process.stdin.isTTY) {
      password = await askQuestion("Masukkan kata sandi (minimal 8 karakter): ");
    }
    if (!password) {
      password = "admin_password_123";
    }
  }

  if (password.length < 8) {
    console.error("Gagal: Kata sandi minimal 8 karakter.");
    process.exit(1);
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check if admin already exists (idempotent)
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { accounts: true },
  });

  if (existingUser) {
    const hashedPassword = await hash(password);
    const credentialAccount = existingUser.accounts.find((a) => a.providerId === "credential");

    if (credentialAccount) {
      await prisma.account.update({
        where: { id: credentialAccount.id },
        data: {
          accountId: existingUser.id,
          password: hashedPassword,
        },
      });
    } else {
      await prisma.account.create({
        data: {
          userId: existingUser.id,
          providerId: "credential",
          accountId: existingUser.id,
          password: hashedPassword,
        },
      });
    }

    await prisma.user.update({
      where: { id: existingUser.id },
      data: { role: UserRole.ADMIN },
    });

    console.log(`Akun admin (${normalizedEmail}) berhasil diperbarui dengan peran ADMIN dan kata sandi baru.`);
    process.exit(0);
  }

  const hashedPassword = await hash(password);

  const newUser = await prisma.user.create({
    data: {
      name,
      email: normalizedEmail,
      role: UserRole.ADMIN,
      auditLogs: {
        create: {
          action: "BOOTSTRAP_ADMIN",
          entityType: "User",
          details: { email: normalizedEmail, role: "ADMIN" },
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

  console.log(`Akun Administrator berhasil dibuat: ${newUser.name} (${newUser.email}) [ID: ${newUser.id}]`);
}

main()
  .catch((err) => {
    console.error("Gagal membuat akun admin:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
