import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_TIMEZONE: z.string().default("Asia/Jakarta"),
  DATABASE_URL: z.string().default("postgresql://absensi_user:absensi_password@localhost:5432/absensi_db?schema=public"),
  BETTER_AUTH_SECRET: z.string().default("dev-better-auth-secret-key-32-chars-long"),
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
