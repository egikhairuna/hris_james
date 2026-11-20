// Device Endpoint: GET /iclock/getrequest
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsCommandService } from "@/server/adms/command";
import { AdmsResponder } from "@/server/adms/responder";
import { RawDeviceRequest } from "@/server/adms/types";

export async function GET(req: NextRequest) {
  const query: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((val, key) => {
    query[key] = val;
  });

  const headers: Record<string, string> = {};
  req.headers.forEach((val, key) => {
    headers[key] = val;
  });

  const sourceIp =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";

  const rawReq: RawDeviceRequest = {
    method: "GET",
    path: req.nextUrl.pathname,
    query,
    headers,
    rawBody: null,
    sourceIp,
    receivedAt: new Date(),
  };

  const sn = query.SN || query.sn || "UNKNOWN";

  // Capture mode: store raw request telemetry
  await AdmsCaptureService.captureRequest(rawReq);

  // Check command queue for pending command
  const pendingCmd = await AdmsCommandService.getNextPendingCommand(sn);
  const response = AdmsResponder.generateGetRequestResponse(pendingCmd);

  return new Response(response.body, {
    status: response.statusCode,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
