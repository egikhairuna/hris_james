import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/db";
import { hash, verify } from "@node-rs/argon2";
import { env } from "@/lib/env";

// OWASP-aligned argon2id parameters (19 MiB memory, 2 iterations, 1 lane)
const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

const isProd = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    password: {
      hash: async (password: string) => {
        return hash(password, ARGON2_OPTIONS);
      },
      verify: async ({ hash: passwordHash, password }: { hash: string; password: string }) => {
        return verify(passwordHash, password);
      },
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "VIEWER",
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 12, // 12 hours absolute session lifetime
    updateAge: 60 * 60, // refresh expiry every 1 hour of activity
    cookieCache: {
      enabled: false, // Disabled so role changes and session revocations take effect immediately
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 5,
      },
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-real-ip", "x-forwarded-for"],
    },
    useSecureCookies: isProd,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
    },
  },
});
