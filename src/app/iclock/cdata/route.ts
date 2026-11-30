// Device Endpoint: GET/POST /iclock/cdata
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsResponder } from "@/server/adms/responder";
import { AdmsIngestService } from "@/server/adms/ingest";
import { RawDeviceRequest } from "@/server/adms/types";
import {
  checkAdmsRateLimit,
  extractTrustedClientIp,
  readBoundedBody,
  stripSensitiveHeaders,
  validateDeviceSn,
} from "@/server/adms/http-guard";
import { logger } from "@/lib/logger";

function extractRequestData(req: NextRequest, rawBody: string | null): RawDeviceRequest {
  const query: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((val, key) => {
    query[key] = val;
  });

  return {
    method: req.method,
    path: req.nextUrl.pathname,
    query,
    headers: stripSensitiveHeaders(req.headers),
    rawBody,
    sourceIp: extractTrustedClientIp(req),
    receivedAt: new Date(),
  };
}

export async function GET(req: NextRequest) {
  const rawSn = req.nextUrl.searchParams.get("SN") || req.nextUrl.searchParams.get("sn");
  const sn = validateDeviceSn(rawSn);
  if (!sn) {
    return new Response("Invalid SN\n", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const clientIp = extractTrustedClientIp(req);
  const limit = checkAdmsRateLimit(clientIp, sn);
  if (!limit.allowed) {
    return new Response("Rate limit exceeded\n", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Retry-After": String(limit.retryAfterSec),
      },
    });
  }

  const rawReq = extractRequestData(req, null);

  // Capture mode: store raw request telemetry
  const { device } = await AdmsCaptureService.captureRequest(rawReq);

  // DISABLED devices: respond OK but store nothing
  if (device?.status === "DISABLED") {
    return new Response("OK\n", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // Return standard handshake options
  const response = AdmsResponder.generateHandshakeResponse(sn);

  return new Response(response.body, {
    status: response.statusCode,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export async function POST(req: NextRequest) {
  const rawSn = req.nextUrl.searchParams.get("SN") || req.nextUrl.searchParams.get("sn");
  const sn = validateDeviceSn(rawSn);
  if (!sn) {
    return new Response("Invalid SN\n", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const clientIp = extractTrustedClientIp(req);
  const limit = checkAdmsRateLimit(clientIp, sn);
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

  const rawReq = extractRequestData(req, rawBody);
  const table = rawReq.query.table || rawReq.query.TABLE || "UNKNOWN";

  // Capture mode: store raw request telemetry
  const { device } = await AdmsCaptureService.captureRequest(rawReq);

  // DISABLED devices: respond OK but store nothing
  if (device?.status === "DISABLED") {
    const response = AdmsResponder.generateUploadAck();
    return new Response(response.body, {
      status: response.statusCode,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  }

  // If device uploads biometric templates (FP/FACE/BIOPHOTO), acknowledge and discard (UU PDP)
  if (table === "FP" || table === "FACE" || table === "BIOPHOTO") {
    return new Response("OK\n", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // Process data ingestion based on table type
  try {
    if (table === "ATTLOG") {
      await AdmsIngestService.ingestAttlog(sn, rawBody, rawReq.receivedAt);
    } else if (table === "USERINFO" || table === "OPERLOG") {
      await AdmsIngestService.ingestUserInfo(sn, rawBody);
    }
  } catch (error) {
    logger.error({ err: error, sn, table }, "Error during ADMS data ingestion");
  }

  // Return standard upload acknowledgement
  const response = AdmsResponder.generateUploadAck();

  return new Response(response.body, {
    status: response.statusCode,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
