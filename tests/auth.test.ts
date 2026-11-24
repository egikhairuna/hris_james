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

  it("successfully signs in an active admin user via Better Auth", async () => {
    const res = await auth.api.signInEmail({
      body: {
        email: "egi@jamesboogie.com",
        password: "newpassword123",
      },
    });

    expect(res).toBeDefined();
    expect(res.user).toBeDefined();
    expect(res.user.email).toBe("egi@jamesboogie.com");
    expect(res.user.role).toBe("ADMIN");
  });
});
