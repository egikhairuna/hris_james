// Device Endpoint: POST /iclock/devicecmd
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsCommandService } from "@/server/adms/command";
import { AdmsResponder } from "@/server/adms/responder";
import { RawDeviceRequest } from "@/server/adms/types";
import {
  checkAdmsRateLimit,
  extractTrustedClientIp,
  readBoundedBody,
  stripSensitiveHeaders,
  validateDeviceSn,
} from "@/server/adms/http-guard";

export async function POST(req: NextRequest) {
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

  const { body: rawBody, tooLarge } = await readBoundedBody(req);
  if (tooLarge) {
    return new Response("Payload Too Large\n", {
      status: 413,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const rawReq: RawDeviceRequest = {
    method: "POST",
    path: req.nextUrl.pathname,
    query,
    headers: stripSensitiveHeaders(req.headers),
    rawBody,
    sourceIp,
    receivedAt: new Date(),
  };

  // Capture mode: store raw request telemetry
  await AdmsCaptureService.captureRequest(rawReq);

  // Record command execution result
  await AdmsCommandService.recordCommandResult(sn, rawBody);

  const response = AdmsResponder.generateDeviceCmdAck();

  return new Response(response.body, {
    status: response.statusCode,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
