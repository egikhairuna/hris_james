import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { UserRole } from "@prisma/client";
import { validatePasswordStrength } from "@/lib/password-policy";
import { proxy } from "@/proxy";

// Mock Next.js server primitives
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    connection: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockSession = {
  user: {
    id: "viewer-1",
    name: "Pengamat",
    email: "viewer@example.com",
    role: UserRole.VIEWER,
  },
  session: {
    id: "sess-1",
    userId: "viewer-1",
    expiresAt: new Date(Date.now() + 3600_000),
    token: "tok-1",
  },
};

vi.mock("@/lib/auth-guard", () => ({
  requireSession: vi.fn(async () => mockSession),
  requireRole: vi.fn(async (...allowed: UserRole[]) => {
    if (!allowed.includes(mockSession.user.role)) {
      throw new Error(`FORBIDDEN: Peran ${mockSession.user.role} tidak memiliki hak akses.`);
    }
    return mockSession;
  }),
  getCurrentSession: vi.fn(async () => mockSession),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    device: {
      findFirst: vi.fn().mockResolvedValue({ id: "dev-1", sn: "SN001", name: "Term 1", status: "PENDING" }),
    },
  },
}));

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: () => ({
    GET: vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
    POST: vi.fn(async () => new Response(JSON.stringify({ error: "Invalid credentials" }), { status: 401 })),
  }),
}));

vi.mock("@/lib/auth", () => ({
  auth: {},
}));

describe("P1 Security Hardening", () => {
  beforeEach(() => {
    mockSession.user.role = UserRole.VIEWER;
  });

  it("enforces 12-character minimum password policy and rejects common passwords", () => {
    expect(validatePasswordStrength("short123").valid).toBe(false);
    expect(validatePasswordStrength("admin_password_123").valid).toBe(false);
    expect(validatePasswordStrength("password1234").valid).toBe(false);
    expect(validatePasswordStrength("Kuat!Sandi#2026").valid).toBe(true);
  });

  it("blocks VIEWER from payroll, raw device telemetry, ingest errors, and settings", async () => {
    const payrollActions = await import("@/app/payroll/actions");
    const devicesActions = await import("@/app/devices/actions");
    const settingsActions = await import("@/app/settings/actions");

    expect("sendPayslipEmail" in payrollActions).toBe(false);

    await expect(payrollActions.getPayrollData()).rejects.toThrow(/FORBIDDEN/);
    await expect(devicesActions.getRawRequests(10)).rejects.toThrow(/FORBIDDEN/);
    await expect(devicesActions.getIngestErrors(10)).rejects.toThrow(/FORBIDDEN/);
    await expect(settingsActions.getSettingsData()).rejects.toThrow(/FORBIDDEN/);

    // Banner status must fail closed for VIEWER
    const banner = await devicesActions.getPendingDeviceBannerStatus();
    expect(banner).toEqual({ hasPending: false, pendingDevice: null });
  });

  it("enforces server-side lockout on /api/auth/sign-in/email when hammered directly", async () => {
    const { POST } = await import("@/app/api/auth/[...all]/route");
    const targetEmail = `hammer_${Date.now()}@example.com`;

    for (let i = 0; i < 5; i++) {
      const req = new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: "wrongpassword123" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    }

    // 6th attempt must be blocked with 429 and Retry-After
    const blockedReq = new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: targetEmail, password: "wrongpassword123" }),
    });
    const blockedRes = await POST(blockedReq);
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("Retry-After")).toBeTruthy();
  });

  it("returns minimal { status: 'ok' } publicly on /api/health without device details", async () => {
    const { GET } = await import("@/app/api/health/route");
    const req = new NextRequest("http://localhost:3000/api/health");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ status: "ok" });
    expect(json.deviceActivity).toBeUndefined();
    expect(json.uptimeSeconds).toBeUndefined();
  });

  it("does not allow arbitrary .png or .js suffixes to bypass proxy authentication redirect", () => {
    const req = new NextRequest("http://localhost:3000/api/employees/123/photo.png");
    const res = proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });
});
