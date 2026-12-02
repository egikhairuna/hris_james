"use server";

// Server Actions for Reports Page and On-Screen Preview
// Governing Rule: R-02 (no em dashes)

import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { logger } from "@/lib/logger";
import { fetchReportDataset } from "@/server/reports/data";
import { ReportDataset } from "@/server/reports/types";
import { requireSession } from "@/lib/auth-guard";
import { getCurrentWibMonth } from "@/lib/employee-utils";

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

  const wib = getCurrentWibMonth();
  const daysInWibMonth = new Date(Date.UTC(wib.year, wib.month, 0)).getUTCDate();
  const defaultStart = `${wib.year}-${String(wib.month).padStart(2, "0")}-01`;
  const defaultEnd = `${wib.year}-${String(wib.month).padStart(2, "0")}-${String(daysInWibMonth).padStart(2, "0")}`;

  const startDate = params?.startDate || defaultStart;
  const endDate = params?.endDate || defaultEnd;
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
        where: { status: "ACTIVE", isAttendanceExempt: false },
        orderBy: [
          { joinedAt: { sort: "asc", nulls: "last" } },
          { employeeNo: "asc" },
          { name: "asc" },
        ],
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
