import { describe, it, expect } from "vitest";
import { env } from "@/lib/env";

describe("Environment Schema Validation", () => {
  it("loads default timezone as Asia/Jakarta", () => {
    expect(env.APP_TIMEZONE).toBe("Asia/Jakarta");
  });

  it("loads default ADMS deduction window", () => {
    expect(env.ADMS_DEDUP_WINDOW_SECONDS).toBe(60);
  });

  it("validates database URL presence", () => {
    expect(env.DATABASE_URL).toBeDefined();
    expect(env.DATABASE_URL.length).toBeGreaterThan(0);
  });
});
