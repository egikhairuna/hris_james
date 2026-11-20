import { describe, it, expect, vi } from "vitest";
import { AdmsResponder } from "@/server/adms/responder";
import { GET as getCdata, POST as postCdata } from "@/app/iclock/cdata/route";
import { GET as getRequest } from "@/app/iclock/getrequest/route";
import { POST as postDeviceCmd } from "@/app/iclock/devicecmd/route";
import { NextRequest } from "next/server";

// Mock capture and command services so tests run completely isolated from database
vi.mock("@/server/adms/capture", () => ({
  AdmsCaptureService: {
    captureRequest: vi.fn().mockResolvedValue({ device: null, rawRequestId: "mock_id" }),
  },
}));

vi.mock("@/server/adms/ingest", () => ({
  AdmsIngestService: {
    ingestAttlog: vi.fn().mockResolvedValue({
      totalLines: 1,
      insertedPunches: 1,
      duplicatePunches: 0,
      errorCount: 0,
      clockDriftWarning: false,
    }),
    ingestUserInfo: vi.fn().mockResolvedValue({ updated: 0, created: 1 }),
  },
}));

vi.mock("@/server/adms/command", () => ({
  AdmsCommandService: {
    getNextPendingCommand: vi.fn().mockResolvedValue(null),
    recordCommandResult: vi.fn().mockResolvedValue(true),
  },
}));

describe("ADMS Protocol Responders", () => {
  it("generates standard handshake response starting with GET OPTION FROM", () => {
    const res = AdmsResponder.generateHandshakeResponse("ZKT_TEST_123", {
      timezoneHours: 7,
      realtime: 1,
    });

    expect(res.statusCode).toBe(200);
    expect(res.contentType).toBe("text/plain");
    expect(res.body.startsWith("GET OPTION FROM: ZKT_TEST_123\n")).toBe(true);
    expect(res.body).toContain("TimeZone=7\n");
    expect(res.body).toContain("Realtime=1\n");
    expect(res.body).toContain("TransFlag=1111000000\n");
  });

  it("generates upload acknowledgement 'OK'", () => {
    const res = AdmsResponder.generateUploadAck();
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("OK\n");
  });

  it("generates getrequest response for empty command queue", () => {
    const res = AdmsResponder.generateGetRequestResponse(null);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("OK\n");
  });

  it("generates getrequest formatted command when command is pending", () => {
    const res = AdmsResponder.generateGetRequestResponse({
      id: "cmd_999",
      command: "DATA USER",
    });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("C:cmd_999:DATA USER\n");
  });

  it("generates devicecmd acknowledgement 'OK'", () => {
    const res = AdmsResponder.generateDeviceCmdAck();
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("OK\n");
  });
});

describe("ADMS Route Handlers (/iclock/*)", () => {
  it("GET /iclock/cdata returns 200 with GET OPTION FROM plain text", async () => {
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=TEST_SN_999&options=all");
    const res = await getCdata(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    const text = await res.text();
    expect(text.startsWith("GET OPTION FROM: TEST_SN_999\n")).toBe(true);
  });

  it("POST /iclock/cdata with ATTLOG returns 200 OK", async () => {
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=TEST_SN_999&table=ATTLOG", {
      method: "POST",
      body: "22090011\t2026-09-01 08:58:12\t0\t1\n",
    });
    const res = await postCdata(req);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe("OK\n");
  });

  it("POST /iclock/cdata with FP/FACE acknowledges and discards biometric payload (UU PDP)", async () => {
    const req = new NextRequest("http://localhost:3000/iclock/cdata?SN=TEST_SN_999&table=FP", {
      method: "POST",
      body: "BIOMETRIC_RAW_TEMPLATE_DATA_HERE",
    });
    const res = await postCdata(req);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe("OK\n");
  });

  it("GET /iclock/getrequest returns OK when no command pending", async () => {
    const req = new NextRequest("http://localhost:3000/iclock/getrequest?SN=TEST_SN_999");
    const res = await getRequest(req);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe("OK\n");
  });

  it("POST /iclock/devicecmd returns 200 OK", async () => {
    const req = new NextRequest("http://localhost:3000/iclock/devicecmd?SN=TEST_SN_999", {
      method: "POST",
      body: "ID=cmd_123&Return=0&CMD=DATA USER\n",
    });
    const res = await postDeviceCmd(req);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe("OK\n");
  });
});
