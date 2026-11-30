import { describe, it, expect, vi, beforeEach } from "vitest";
import { getCurrentSession, requireSession, requireRole } from "@/lib/auth-guard";
import { UserRole } from "@prisma/client";
import { checkRateLimit, recordFailedAttempt, resetRateLimit } from "@/lib/rate-limit";
import { auth } from "@/lib/auth";

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

describe("Authentication & Role Authorization Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Session Validation", () => {
    it("returns null when no active session exists", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValueOnce(null as never);
      const session = await getCurrentSession();
      expect(session).toBeNull();
    });

    it("throws UNAUTHORIZED when requireSession is called without active session", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValueOnce(null as never);
      await expect(requireSession()).rejects.toThrow("UNAUTHORIZED");
    });

    it("returns authenticated session when session is valid", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValueOnce({
        user: {
          id: "usr_hr_1",
          name: "Staf HR",
          email: "hr@perusahaan.co.id",
          role: "HR",
          image: null,
        },
        session: {
          id: "sess_1",
          userId: "usr_hr_1",
          expiresAt: new Date(Date.now() + 3600000),
          token: "tok_123",
        },
      } as never);

      const session = await requireSession();
      expect(session.user.id).toBe("usr_hr_1");
      expect(session.user.role).toBe(UserRole.HR);
    });
  });

  describe("Role Matrix & Permission Enforcement", () => {
    it("throws FORBIDDEN when user role is not in allowed roles", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValue({
        user: {
          id: "usr_viewer_1",
          name: "Pengamat",
          email: "viewer@perusahaan.co.id",
          role: "VIEWER",
          image: null,
        },
        session: {
          id: "sess_viewer",
          userId: "usr_viewer_1",
          expiresAt: new Date(Date.now() + 3600000),
          token: "tok_viewer",
        },
      } as never);

      // VIEWER trying to access HR/ADMIN action
      await expect(requireRole(UserRole.ADMIN, UserRole.HR)).rejects.toThrow("FORBIDDEN");

      // VIEWER trying to access ADMIN-only action
      await expect(requireRole(UserRole.ADMIN)).rejects.toThrow("FORBIDDEN");
    });

    it("allows HR role to access HR operations but blocks from ADMIN-only settings", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValue({
        user: {
          id: "usr_hr_1",
          name: "Staf HR",
          email: "hr@perusahaan.co.id",
          role: "HR",
          image: null,
        },
        session: {
          id: "sess_hr",
          userId: "usr_hr_1",
          expiresAt: new Date(Date.now() + 3600000),
          token: "tok_hr",
        },
      } as never);

      // HR accessing HR/ADMIN allowed action
      const session = await requireRole(UserRole.ADMIN, UserRole.HR);
      expect(session.user.role).toBe(UserRole.HR);

      // HR accessing ADMIN-only action
      await expect(requireRole(UserRole.ADMIN)).rejects.toThrow("FORBIDDEN");
    });

    it("allows ADMIN role to access both ADMIN and operational actions", async () => {
      vi.mocked(auth.api.getSession).mockResolvedValue({
        user: {
          id: "usr_admin_1",
          name: "Administrator",
          email: "admin@perusahaan.co.id",
          role: "ADMIN",
          image: null,
        },
        session: {
          id: "sess_admin",
          userId: "usr_admin_1",
          expiresAt: new Date(Date.now() + 3600000),
          token: "tok_admin",
        },
      } as never);

      const adminSession = await requireRole(UserRole.ADMIN);
      expect(adminSession.user.role).toBe(UserRole.ADMIN);

      const opSession = await requireRole(UserRole.ADMIN, UserRole.HR);
      expect(opSession.user.role).toBe(UserRole.ADMIN);
    });
  });

  describe("Login Rate Limiter", () => {
    const testKey = "127.0.0.1:test@example.com";

    beforeEach(() => {
      resetRateLimit(testKey);
    });

    it("allows up to 5 attempts and throttles on the 6th attempt", () => {
      // 5 initial attempts should be allowed
      for (let i = 0; i < 5; i++) {
        const check = checkRateLimit(testKey, 5, 60000);
        expect(check.allowed).toBe(true);
        expect(check.remaining).toBe(5 - i);
        recordFailedAttempt(testKey, 60000);
      }

      // 6th attempt must be blocked
      const blockedCheck = checkRateLimit(testKey, 5, 60000);
      expect(blockedCheck.allowed).toBe(false);
      expect(blockedCheck.remaining).toBe(0);
      expect(blockedCheck.retryAfterSec).toBeGreaterThan(0);
    });

    it("resets rate limit counter upon successful authentication", () => {
      for (let i = 0; i < 4; i++) {
        recordFailedAttempt(testKey, 60000);
      }
      expect(checkRateLimit(testKey, 5, 60000).remaining).toBe(1);

      resetRateLimit(testKey);
      expect(checkRateLimit(testKey, 5, 60000).remaining).toBe(5);
    });
  });
});
