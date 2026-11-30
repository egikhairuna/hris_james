import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  extractTrustedClientIp,
  validateDeviceSn,
  stripSensitiveHeaders,
  readBoundedBody,
} from "@/server/adms/http-guard";
import { publishLiveEvent } from "@/server/live/events";

vi.mock("@/lib/auth-guard", () => ({
  getCurrentSession: vi.fn().mockResolvedValue({
    user: { id: "admin-1", name: "Admin", email: "admin@example.com", role: "ADMIN" },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date(Date.now() + 3600_000), token: "t1" },
  }),
}));

const mockRawCreate = vi.fn().mockResolvedValue({ id: "raw-1" });
const mockDeviceFind = vi.fn().mockResolvedValue({
  id: "dev-1",
  sn: "SNTEST001",
  status: "ACTIVE",
  pushver: "2.4.1",
  firmware: "69",
});
const mockDeviceUpdate = vi.fn().mockResolvedValue({
  id: "dev-1",
  sn: "SNTEST001",
  status: "ACTIVE",
});
const mockCmdCreate = vi.fn(async ({ data }: { data: { id: string; command: string } }) => data);

vi.mock("@/lib/db", () => ({
  prisma: {
    device: {
      findUnique: (...args: unknown[]) => mockDeviceFind(...args),
      update: (...args: unknown[]) => mockDeviceUpdate(...args),
      count: vi.fn().mockResolvedValue(0),
    },
    deviceRawRequest: {
      create: (...args: unknown[]) => mockRawCreate(...args),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    deviceCommand: {
      create: (arg: { data: { id: string; command: string } }) => mockCmdCreate(arg),
    },
    $queryRaw: vi.fn().mockResolvedValue([{ pg_try_advisory_lock: false }]),
  },
}));

describe("P2 ADMS Endpoint Hardening & SSE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.TRUSTED_PROXY;
  });

  it("validates SN format and rejects malformed serial numbers", () => {
    expect(validateDeviceSn("GED7250300628")).toBe("GED7250300628");
    expect(validateDeviceSn("ab")).toBeNull();
    expect(validateDeviceSn("BAD;DROP TABLE")).toBeNull();
    expect(validateDeviceSn("../etc/passwd")).toBeNull();
  });

  it("ignores x-forwarded-for unless TRUSTED_PROXY=true and takes last proxy hop", () => {
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=GED7250300628", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.55" },
    });
    expect(extractTrustedClientIp(req)).toBe("direct");

    process.env.TRUSTED_PROXY = "true";
    expect(extractTrustedClientIp(req)).toBe("203.0.113.55");
  });

  it("strips sensitive headers (cookie, authorization) before storing", () => {
    const headers = new Headers({
      "user-agent": "iClock Proxy/1.09",
      cookie: "session=secret",
      authorization: "Bearer secret",
      "x-api-key": "key123",
    });
    const safe = stripSensitiveHeaders(headers);
    expect(safe["user-agent"]).toBe("iClock Proxy/1.09");
    expect(safe["cookie"]).toBeUndefined();
    expect(safe["authorization"]).toBeUndefined();
    expect(safe["x-api-key"]).toBeUndefined();
  });

  it("rejects oversized ADMS bodies (>1MB) with tooLarge=true before buffering", async () => {
    const bigPayload = "A".repeat(1024 * 1024 + 128);
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=GED7250300628&table=ATTLOG", {
      method: "POST",
      body: bigPayload,
    });
    const result = await readBoundedBody(req);
    expect(result.tooLarge).toBe(true);
    expect(result.body).toBeNull();
  });

  it("returns HTTP 413 on POST /iclock/cdata when body exceeds 1MB", async () => {
    const { POST } = await import("@/app/iclock/cdata/route");
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=GED7250300628&table=ATTLOG", {
      method: "POST",
      headers: { "content-length": String(2 * 1024 * 1024) },
      body: "small",
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
  });

  it("does not store empty /iclock/getrequest polls in device_raw_request", async () => {
    const { AdmsCaptureService } = await import("@/server/adms/capture");
    await AdmsCaptureService.captureRequest({
      method: "GET",
      path: "/iclock/getrequest",
      query: { SN: "SNTEST001" },
      headers: {},
      rawBody: null,
      sourceIp: "192.168.1.105",
      receivedAt: new Date(),
    });
    expect(mockDeviceUpdate).toHaveBeenCalled();
    expect(mockRawCreate).not.toHaveBeenCalled();
  });

  it("generates numeric command IDs in AdmsCommandService", async () => {
    const { AdmsCommandService } = await import("@/server/adms/command");
    const cmdId = await AdmsCommandService.requestUserList("dev-1");
    expect(/^\d+$/.test(cmdId)).toBe(true);
  });

  it("delivers published TAP events to an open /api/live/stream SSE connection", async () => {
    const { GET } = await import("@/app/api/live/stream/route");
    const ac = new AbortController();
    const req = new NextRequest("http://localhost:3000/api/live/stream", {
      signal: ac.signal,
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    // First chunk is initial connected comment
    const first = await reader.read();
    expect(decoder.decode(first.value)).toContain("connected");

    // Publish TAP event via globalThis broker and verify stream receives it
    publishLiveEvent("TAP", { pin: "0001", name: "Test Employee", direction: "MASUK" });
    const second = await reader.read();
    const text = decoder.decode(second.value);
    expect(text).toContain("event: TAP");
    expect(text).toContain("Test Employee");

    ac.abort();
    await reader.cancel();
  });
});
