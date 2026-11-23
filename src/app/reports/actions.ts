"use server";

// Server Actions for Reports Page and On-Screen Preview
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { fetchReportDataset } from "@/server/reports/data";
import { ReportDataset } from "@/server/reports/types";
import { requireSession } from "@/lib/auth-guard";

export interface ReportsPageData {
  dataset: ReportDataset;
  departments: { id: string; name: string }[];
  allEmployees: { id: string; pin: string; name: string }[];
  error: string | null;
}

export async function getReportsData(params?: {
  startDate?: string;
  endDate?: string;
  departmentId?: string;
  employeeIds?: string[];
}): Promise<ReportsPageData> {
  await connection();
  await requireSession();

  const startDate = params?.startDate || "2026-09-01";
  const endDate = params?.endDate || "2026-09-30";
  const departmentId = params?.departmentId || "ALL";

  try {
    const [dataset, departments, allEmployees] = await Promise.all([
      fetchReportDataset({
        startDate,
        endDate,
        departmentId,
        employeeIds: params?.employeeIds,
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.employee.findMany({
        where: { status: { in: ["ACTIVE", "PENDING"] } },
        orderBy: { pin: "asc" },
        select: { id: true, pin: true, name: true },
      }),
    ]);

    return {
      dataset,
      departments,
      allEmployees,
      error: null,
    };
  } catch (err) {
    logger.error({ err }, "Failed to fetch reports data for preview");
    return {
      dataset: {
        dateRangeStr: `${startDate} ~ ${endDate}`,
        startDate,
        endDate,
        daysList: [],
        employees: [],
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      departments: [],
      allEmployees: [],
      error: "Gagal memuat pratinjau data laporan.",
    };
  }
}
