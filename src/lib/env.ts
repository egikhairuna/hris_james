import { z } from "zod";

const isTest = process.env.NODE_ENV === "test";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_TIMEZONE: z.string().default("Asia/Jakarta"),
  DATABASE_URL: z.string().default("postgresql://absensi_user:absensi_password@localhost:5432/absensi_db?schema=public"),
  BETTER_AUTH_SECRET: isTest
    ? z.string().min(32).default("test-better-auth-secret-key-32-chars-long")
    : z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters long"),
  BETTER_AUTH_URL: z.string().default("http://localhost:3000"),
  ADMS_HTTP_PORT: z.coerce.number().default(3000),
  ADMS_TIMEZONE: z.string().default("Asia/Jakarta"),
  ADMS_DEDUP_WINDOW_SECONDS: z.coerce.number().default(60),
});

export const env = envSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  APP_TIMEZONE: process.env.APP_TIMEZONE,
  DATABASE_URL: process.env.DATABASE_URL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  ADMS_HTTP_PORT: process.env.ADMS_HTTP_PORT,
  ADMS_TIMEZONE: process.env.ADMS_TIMEZONE,
  ADMS_DEDUP_WINDOW_SECONDS: process.env.ADMS_DEDUP_WINDOW_SECONDS,
});
