// Device Endpoint: GET /iclock/getrequest
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsCommandService } from "@/server/adms/command";
import { AdmsResponder } from "@/server/adms/responder";
import { RawDeviceRequest } from "@/server/adms/types";
import {
  checkAdmsRateLimit,
  extractTrustedClientIp,
  stripSensitiveHeaders,
  validateDeviceSn,
} from "@/server/adms/http-guard";

export async function GET(req: NextRequest) {
  const query: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((val, key) => {
    query[key] = val;
  });

  const sn = validateDeviceSn(query.SN || query.sn);
  if (!sn) {
    return new Response("Invalid SN\n", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const sourceIp = extractTrustedClientIp(req);
  const limit = checkAdmsRateLimit(sourceIp, sn);
  if (!limit.allowed) {
    return new Response("Rate limit exceeded\n", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": String(limit.retryAfterSec),
      },
    });
  }

  const rawReq: RawDeviceRequest = {
    method: "GET",
    path: req.nextUrl.pathname,
    query,
    headers: stripSensitiveHeaders(req.headers),
    rawBody: null,
    sourceIp,
    receivedAt: new Date(),
  };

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
