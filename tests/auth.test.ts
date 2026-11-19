import { describe, it, expect } from "vitest";
import { hash, verify } from "@node-rs/argon2";
import { auth } from "@/lib/auth";

describe("Authentication & Argon2id Hashing", () => {
  it("initializes Better Auth instance", () => {
    expect(auth).toBeDefined();
    expect(auth.api).toBeDefined();
  });

  it("hashes and verifies password using argon2id", async () => {
    const password = "secureMasterPassword123!";
    const hashedPassword = await hash(password);

    expect(hashedPassword).toBeDefined();
    expect(hashedPassword.startsWith("$argon2id$")).toBe(true);

    const isMatch = await verify(hashedPassword, password);
    expect(isMatch).toBe(true);

    const isWrongMatch = await verify(hashedPassword, "wrongPassword");
    expect(isWrongMatch).toBe(false);
  });
});
