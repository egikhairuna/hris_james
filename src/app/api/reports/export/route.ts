// Route Handler for Streaming Excel Reports (XLSX and XLS BIFF8)
// Cap at 366 days and records immutable AuditLog entry.
// Governing Rule: R-02 (no em dashes)

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { fetchReportDataset } from "@/server/reports/data";
import { buildExcelJsWorkbook } from "@/server/reports/exceljs-generator";
import { buildSheetJsBiff8Buffer } from "@/server/reports/sheetjs-generator";
import { buildHorizontalMonthlyReportWorkbook } from "@/server/reports/horizontal-sheet-generator";
import { getCurrentSession } from "@/lib/auth-guard";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getCurrentWibMonth } from "@/lib/employee-utils";
import { UserRole } from "@prisma/client";

export async function GET(req: NextRequest) {
  // Enforce session and authorization: ADMIN and HR can export; VIEWER cannot export personal data
  const session = await getCurrentSession();
  if (!session) {
    return new Response(JSON.stringify({ error: "UNAUTHORIZED" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (session.user.role !== UserRole.ADMIN && session.user.role !== UserRole.HR) {
    return new Response(JSON.stringify({ error: "FORBIDDEN: Peran Pengamat tidak diizinkan mengekspor data laporan." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Rate limit: max 5 exports per minute per user to prevent DOS
  const rateLimit = consumeRateLimit(`export_${session.user.id}`, 5, 60 * 1000);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        error: `Batas ekspor terlampaui (maks. 5 kali per menit). Silakan coba lagi dalam ${rateLimit.retryAfterSec} detik.`,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rateLimit.retryAfterSec),
        },
      }
    );
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const wib = getCurrentWibMonth();
    const daysInWibMonth = new Date(Date.UTC(wib.year, wib.month, 0)).getUTCDate();
    const defaultStart = `${wib.year}-${String(wib.month).padStart(2, "0")}-01`;
    const defaultEnd = `${wib.year}-${String(wib.month).padStart(2, "0")}-${String(daysInWibMonth).padStart(2, "0")}`;

    const startDate = searchParams.get("startDate") || defaultStart;
    const endDate = searchParams.get("endDate") || defaultEnd;
    const departmentId = searchParams.get("departmentId") || "ALL";
    const format = (searchParams.get("format") || "xlsx").toLowerCase() as "xlsx" | "xls";
    const employeeIdsParam = searchParams.get("employeeIds");
    const employeeIds = employeeIdsParam ? employeeIdsParam.split(",").filter(Boolean) : undefined;

    // Validate 366 days period cap
    const dStart = new Date(startDate);
    const dEnd = new Date(endDate);
    const diffDays = Math.ceil((dEnd.getTime() - dStart.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays > 366) {
      return new Response("Rentang tanggal melebihi batas maksimal 366 hari.", { status: 400 });
    }

    if (diffDays < 0) {
      return new Response("Tanggal awal tidak boleh lebih besar dari tanggal akhir.", { status: 400 });
    }

    // Determine included sheets
    const sheetsParam = searchParams.get("sheets");
    const includedSheets = {
      jadwalInfo: !sheetsParam || sheetsParam.includes("jadwalInfo"),
      statAbsen: !sheetsParam || sheetsParam.includes("statAbsen"),
      lapLogAbsen: !sheetsParam || sheetsParam.includes("lapLogAbsen"),
      exceptionStat: !sheetsParam || sheetsParam.includes("exceptionStat"),
      kartuLaporan: !sheetsParam || sheetsParam.includes("kartuLaporan"),
    };

    // Fetch dataset
    const dataset = await fetchReportDataset({
      startDate,
      endDate,
      departmentId,
      employeeIds,
    });

    const layout = searchParams.get("layout");
    const singleSheet = searchParams.get("singleSheet") === "true";
    const isHorizontal = layout === "horizontal" || singleSheet;

    const filename = isHorizontal
      ? `Rekap-Presensi-Bulanan_${startDate}_${endDate}.xlsx`
      : `Laporan-Absensi_${startDate}_${endDate}.${format}`;

    let fileBuffer: Buffer | Uint8Array;
    let contentType: string;

    if (isHorizontal) {
      const wb = await buildHorizontalMonthlyReportWorkbook(dataset);
      const raw = await wb.xlsx.writeBuffer();
      fileBuffer = Buffer.from(raw);
      contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    } else if (format === "xls") {
      fileBuffer = buildSheetJsBiff8Buffer(dataset, includedSheets);
      contentType = "application/vnd.ms-excel";
    } else {
      const wb = await buildExcelJsWorkbook(dataset, includedSheets);
      const raw = await wb.xlsx.writeBuffer();
      fileBuffer = Buffer.from(raw);
      contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }

    // Record AuditLog entry
    try {
      await prisma.auditLog.create({
        data: {
          userId: session.user.id,
          action: "EXPORT_REPORT",
          entityType: "Report",
          details: {
            filename,
            format,
            startDate,
            endDate,
            employeeCount: dataset.employees.length,
            sheetCount: Object.values(includedSheets).filter(Boolean).length,
          },
        },
      });
    } catch {
      // Non-blocking audit failure
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Content-Disposition", `attachment; filename="${filename}"`);
    headers.set("Content-Length", String(fileBuffer.length));

    return new Response(new Uint8Array(fileBuffer), {
      status: 200,
      headers,
    });
  } catch (err) {
    logger.error({ err }, "Error generating Excel report export");
    return new Response("Terjadi kesalahan saat menghasilkan file laporan.", { status: 500 });
  }
}
