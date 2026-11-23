// Device Endpoint: GET/POST /iclock/cdata
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { AdmsCaptureService } from "@/server/adms/capture";
import { AdmsResponder } from "@/server/adms/responder";
import { AdmsIngestService } from "@/server/adms/ingest";
import { RawDeviceRequest } from "@/server/adms/types";
import { logger } from "@/lib/logger";

function extractRequestData(req: NextRequest, rawBody: string | null): RawDeviceRequest {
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

  return {
    method: req.method,
    path: req.nextUrl.pathname,
    query,
    headers,
    rawBody,
    sourceIp,
    receivedAt: new Date(),
  };
}

export async function GET(req: NextRequest) {
  const rawReq = extractRequestData(req, null);
  const sn = rawReq.query.SN || rawReq.query.sn || "UNKNOWN";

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
  let rawBody: string | null = null;
  try {
    rawBody = await req.text();
  } catch {
    rawBody = null;
  }

  const rawReq = extractRequestData(req, rawBody);
  const sn = rawReq.query.SN || rawReq.query.sn || "UNKNOWN";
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
