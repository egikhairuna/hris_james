import { z } from "zod";

const isTest = process.env.NODE_ENV === "test";
const isProdRuntime =
  process.env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build";

const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "supersecret-better-auth-key-change-in-production",
  "replace-with-a-secure-random-32-byte-hex-secret-in-production",
  "test-better-auth-secret-key-32-chars-long",
]);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_TIMEZONE: z.string().default("Asia/Jakarta"),
    DATABASE_URL: isProdRuntime
      ? z.string().min(1, "DATABASE_URL is required in production")
      : z
          .string()
          .default(
            "postgresql://absensi_user:absensi_password@localhost:5432/absensi_db?schema=public"
          ),
    BETTER_AUTH_SECRET:
      isTest || process.env.NEXT_PHASE === "phase-production-build"
        ? z.string().min(32).default("test-better-auth-secret-key-32-chars-long")
        : z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters long"),
    BETTER_AUTH_URL: z.string().default("http://localhost:3000"),
    ADMS_HTTP_PORT: z.coerce.number().default(3000),
    ADMS_TIMEZONE: z.string().default("Asia/Jakarta"),
    ADMS_DEDUP_WINDOW_SECONDS: z.coerce.number().default(60),
    ADMS_RAW_RETENTION_DAYS: z.coerce.number().default(14),
    TRUSTED_PROXY: z.string().optional(),
    SETUP_TOKEN: z.string().optional(),
    HEALTH_CHECK_TOKEN: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (isProdRuntime) {
      if (KNOWN_PLACEHOLDER_SECRETS.has(val.BETTER_AUTH_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["BETTER_AUTH_SECRET"],
          message: "BETTER_AUTH_SECRET cannot use a placeholder value in production",
        });
      }
      if (
        val.BETTER_AUTH_URL.startsWith("http://localhost") ||
        val.BETTER_AUTH_URL.startsWith("http://127.0.0.1")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["BETTER_AUTH_URL"],
          message: "BETTER_AUTH_URL cannot point to localhost in production",
        });
      }
    }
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
  ADMS_RAW_RETENTION_DAYS: process.env.ADMS_RAW_RETENTION_DAYS,
  TRUSTED_PROXY: process.env.TRUSTED_PROXY,
  SETUP_TOKEN: process.env.SETUP_TOKEN,
  HEALTH_CHECK_TOKEN: process.env.HEALTH_CHECK_TOKEN,
});
