// Single-Sheet Horizontal Excel Report Generator (James Boogie Format)
// Layout: Side-by-side employee cards from day 1 to end of month.
// Orange highlight for < 8h work, red for Absen, yellow for Sakit, blue for Izin.
// Footer summary: M (Masuk), A (Absen), S (Sakit), L (Lembur), K/T (Kurang Jam / Telat).
// Governing Rule: R-02 (no em dashes)

import ExcelJS from "exceljs";
import { ReportDataset } from "./types";
import { prisma } from "@/lib/db";

// Indonesian standard report weekday abbreviations
const WEEKDAY_NAMES = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"];

export async function buildHorizontalMonthlyReportWorkbook(
  dataset: ReportDataset,
  options?: {
    startDate?: string;
    endDate?: string;
  }
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "HRIS James Boogie";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Rekap Presensi Bulanan", {
    views: [{ state: "frozen", ySplit: 3 }],
    properties: { defaultRowHeight: 18 },
  });

  // Query declared holidays within the report range
  const startDateObj = dataset.daysList[0]
    ? new Date(`${dataset.daysList[0].dateStr}T00:00:00.000Z`)
    : new Date();
  const endDateObj = dataset.daysList[dataset.daysList.length - 1]
    ? new Date(`${dataset.daysList[dataset.daysList.length - 1].dateStr}T23:59:59.999Z`)
    : new Date();

  const holidays = await prisma.holiday.findMany({
    where: {
      date: { gte: startDateObj, lte: endDateObj },
    },
  });

  const holidayDateSet = new Set(
    holidays.map((h) => h.date.toISOString().slice(0, 10))
  );
  const holidayNameMap = new Map(
    holidays.map((h) => [h.date.toISOString().slice(0, 10), h.name])
  );
  const todayWibStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  // Calculate target weekdays (Mon - Fri excluding weekday holidays)
  let targetWorkdays = 0;
  for (const d of dataset.daysList) {
    const dObj = new Date(`${d.dateStr}T00:00:00.000Z`);
    const dayOfWeek = dObj.getUTCDay();
    const isWeekday = dayOfWeek !== 0 && dayOfWeek !== 6;
    const isHoliday = holidayDateSet.has(d.dateStr);

    if (isWeekday && !isHoliday) {
      targetWorkdays++;
    }
  }

  // Border styles
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: { argb: "FFCBD5E1" } },
    left: { style: "thin", color: { argb: "FFCBD5E1" } },
    bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    right: { style: "thin", color: { argb: "FFCBD5E1" } },
  };

  const thickBoxBorder: Partial<ExcelJS.Borders> = {
    top: { style: "medium", color: { argb: "FF1E3A8A" } },
    left: { style: "medium", color: { argb: "FF1E3A8A" } },
    bottom: { style: "medium", color: { argb: "FF1E3A8A" } },
    right: { style: "medium", color: { argb: "FF1E3A8A" } },
  };

  // Color Fills (ARGB)
  const headerBlueFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E3A8A" }, // Dark Blue
  };

  const subheaderFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" }, // Slate 100
  };

  const orangeUnder8hFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFFDBA74" }, // Orange 300
  };

  const redAbsenFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFEF4444" }, // Red 500
  };

  const yellowSakitFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFFEF08A" }, // Yellow 200
  };

  const blueIzinFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF93C5FD" }, // Blue 300
  };

  const grayWeekendFill: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF8FAFC" }, // Slate 50
  };

  // Loop through employees side-by-side
  // Each employee block occupies 4 columns:
  // Col A: Minggu Tgl
  // Col B: Masuk
  // Col C: Keluar
  // Col D: Total
  // Col E: (Optional spacer column)
  const COLS_PER_EMP = 4;
  const GAP_COLS = 1;

  dataset.employees.forEach((emp, empIdx) => {
    const startCol = 1 + empIdx * (COLS_PER_EMP + GAP_COLS);
    const colTgl = startCol;
    const colIn = startCol + 1;
    const colOut = startCol + 2;
    const colTotal = startCol + 3;
    const colGap = startCol + 4;

    // Set Column Widths
    sheet.getColumn(colTgl).width = 9;
    sheet.getColumn(colIn).width = 8;
    sheet.getColumn(colOut).width = 8;
    sheet.getColumn(colTotal).width = 8;
    sheet.getColumn(colGap).width = 2; // Spacer

    // Row 1: Employee Name Header (Merged across 4 columns)
    sheet.mergeCells(1, colTgl, 1, colTotal);
    const nameCell = sheet.getCell(1, colTgl);
    nameCell.value = emp.employee.name;
    nameCell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    nameCell.fill = headerBlueFill;
    nameCell.alignment = { horizontal: "center", vertical: "middle" };

    // Apply border to Row 1
    for (let c = colTgl; c <= colTotal; c++) {
      sheet.getCell(1, c).border = thinBorder;
    }

    // Row 2: Sub-headers
    const hTgl = sheet.getCell(2, colTgl);
    hTgl.value = "Minggu Tgl";
    hTgl.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF1E3A8A" } };
    hTgl.fill = subheaderFill;
    hTgl.alignment = { horizontal: "center", vertical: "middle" };
    hTgl.border = thinBorder;

    const hIn = sheet.getCell(2, colIn);
    hIn.value = "Masuk";
    hIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF1E3A8A" } };
    hIn.fill = subheaderFill;
    hIn.alignment = { horizontal: "center", vertical: "middle" };
    hIn.border = thinBorder;

    const hOut = sheet.getCell(2, colOut);
    hOut.value = "Keluar";
    hOut.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF1E3A8A" } };
    hOut.fill = subheaderFill;
    hOut.alignment = { horizontal: "center", vertical: "middle" };
    hOut.border = thinBorder;

    const hTotal = sheet.getCell(2, colTotal);
    hTotal.value = "Total";
    hTotal.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF1E3A8A" } };
    hTotal.fill = subheaderFill;
    hTotal.alignment = { horizontal: "center", vertical: "middle" };
    hTotal.border = thinBorder;

    // Employee Tracking counters
    let workedDaysCount = 0;
    let sickDaysCount = 0;
    let ktDaysCount = 0;

    // Rows 3..N: Day by Day attendance records
    dataset.daysList.forEach((dayInfo, dayIdx) => {
      const rowIdx = 3 + dayIdx;
      const dayData = emp.days[dayIdx];
      const dObj = new Date(`${dayInfo.dateStr}T00:00:00.000Z`);
      const dayOfWeek = dObj.getUTCDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = holidayDateSet.has(dayInfo.dateStr);

      const cellTgl = sheet.getCell(rowIdx, colTgl);
      const cellIn = sheet.getCell(rowIdx, colIn);
      const cellOut = sheet.getCell(rowIdx, colOut);
      const cellTotal = sheet.getCell(rowIdx, colTotal);

      // Label: "01 KAM", "02 JUM", etc. Highlight both weekends and national holidays in red bold
      const dayStr = String(dayInfo.day).padStart(2, "0");
      const dayName = WEEKDAY_NAMES[dayOfWeek] || dayInfo.dayName;
      const isRedDate = isWeekend || isHoliday;
      cellTgl.value = `${dayStr} ${dayName}`;
      cellTgl.font = {
        name: "Arial",
        size: 8,
        bold: isRedDate,
        color: { argb: isRedDate ? "FFDC2626" : "FF334155" },
      };
      cellTgl.alignment = { horizontal: "center", vertical: "middle" };
      cellTgl.border = thinBorder;

      // Initialize default styles
      cellIn.font = { name: "Arial", size: 8 };
      cellIn.alignment = { horizontal: "center", vertical: "middle" };
      cellIn.border = thinBorder;

      cellOut.font = { name: "Arial", size: 8 };
      cellOut.alignment = { horizontal: "center", vertical: "middle" };
      cellOut.border = thinBorder;

      cellTotal.font = { name: "Arial", size: 8 };
      cellTotal.alignment = { horizontal: "center", vertical: "middle" };
      cellTotal.border = thinBorder;

      const hasPunches = dayData && (dayData.firstIn || dayData.lastOut);
      const dayFlags = dayData?.flags || [];
      const isSick =
        dayData &&
        (dayData.status === "LEAVE_SAKIT" ||
          dayData.status === "SAKIT" ||
          dayFlags.includes("SAKIT"));
      const isIzin =
        dayData &&
        (dayData.status === "LEAVE_IZIN" ||
          dayData.status === "IZIN" ||
          dayData.status === "LEAVE" ||
          dayFlags.includes("IZIN"));
      const isManualLibur =
        dayData &&
        (dayFlags.includes("LIBUR") || (!isWeekend && !isHoliday && dayData.status === "HOLIDAY"));

      if (isSick) {
        sickDaysCount++;
        sheet.mergeCells(rowIdx, colIn, rowIdx, colTotal);
        cellIn.value = "Sakit";
        cellIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF713F12" } };
        cellIn.fill = yellowSakitFill;
        cellIn.alignment = { horizontal: "center", vertical: "middle" };
      } else if (isIzin) {
        sheet.mergeCells(rowIdx, colIn, rowIdx, colTotal);
        cellIn.value = "Izin";
        cellIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF1E3A8A" } };
        cellIn.fill = blueIzinFill;
        cellIn.alignment = { horizontal: "center", vertical: "middle" };
      } else if (isManualLibur && !hasPunches) {
        sheet.mergeCells(rowIdx, colIn, rowIdx, colTotal);
        cellIn.value = "Libur";
        cellIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF334155" } };
        cellIn.fill = grayWeekendFill;
        cellIn.alignment = { horizontal: "center", vertical: "middle" };
      } else if (hasPunches) {
        workedDaysCount++;

        cellIn.value = dayData.firstIn || "-";
        cellOut.value = dayData.lastOut || "-";

        const workedMin = dayData.workedMin || 0;
        const hours = Math.floor(workedMin / 60);
        const mins = workedMin % 60;
        const totalDurationStr = `${hours}:${String(mins).padStart(2, "0")}`;
        cellTotal.value = totalDurationStr;

        // Check if under 8 hours (under 480 minutes)
        if (workedMin < 480 && workedMin > 0) {
          cellTotal.fill = orangeUnder8hFill;
          cellTotal.font = { name: "Arial", size: 8, bold: true, color: { argb: "FF7C2D12" } };
          ktDaysCount++;
        } else if (dayData.lateMin > 0) {
          ktDaysCount++;
        }
      } else {
        // No punches
        if (isHoliday) {
          const hName = holidayNameMap.get(dayInfo.dateStr);
          sheet.mergeCells(rowIdx, colIn, rowIdx, colTotal);
          cellIn.value = hName ? `Libur (${hName})` : "Libur";
          cellIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FFDC2626" } };
          cellIn.fill = grayWeekendFill;
          cellIn.alignment = { horizontal: "center", vertical: "middle" };
        } else if (isWeekend) {
          // Weekend without work
          cellIn.fill = grayWeekendFill;
          cellOut.fill = grayWeekendFill;
          cellTotal.fill = grayWeekendFill;
          cellIn.value = "-";
          cellOut.value = "-";
          cellTotal.value = "-";
        } else if (dayInfo.dateStr > todayWibStr) {
          // Future date not yet passed: leave neutral "-" instead of red Absen
          cellIn.value = "-";
          cellOut.value = "-";
          cellTotal.value = "-";
        } else {
          // Workday absent
          sheet.mergeCells(rowIdx, colIn, rowIdx, colTotal);
          cellIn.value = "Absen";
          cellIn.font = { name: "Arial", size: 8, bold: true, color: { argb: "FFFFFFFF" } };
          cellIn.fill = redAbsenFill;
          cellIn.alignment = { horizontal: "center", vertical: "middle" };
        }
      }
    });

    // Rebalancing calculations per User's Monthly Target Rule:
    let finalM = 0;
    let finalA = 0;
    const finalS = sickDaysCount;
    let finalL = 0;
    const finalKT = ktDaysCount;

    if (workedDaysCount >= targetWorkdays) {
      finalM = targetWorkdays;
      finalL = workedDaysCount - targetWorkdays; // Kelebihan hari dihitung lembur
      finalA = 0;
    } else {
      finalM = workedDaysCount;
      finalL = 0;
      const deficit = targetWorkdays - workedDaysCount;
      finalA = Math.max(0, deficit - sickDaysCount);
    }

    // Summary Rows at Bottom
    const summaryStartRow = 3 + dataset.daysList.length + 1; // 1 row gap
    const summaryRows = [
      { label: "M", val: finalM, desc: "Masuk" },
      { label: "A", val: finalA, desc: "Absen" },
      { label: "S", val: finalS, desc: "Sakit" },
      { label: "L", val: finalL, desc: "Lembur" },
      { label: "K/T", val: finalKT, desc: "Kurang Jam / Telat" },
    ];

    summaryRows.forEach((item, sIdx) => {
      const r = summaryStartRow + sIdx;
      const cellLbl = sheet.getCell(r, colTgl);
      cellLbl.value = item.label;
      cellLbl.font = { name: "Arial", size: 9, bold: true, color: { argb: "FF1E3A8A" } };
      cellLbl.alignment = { horizontal: "center", vertical: "middle" };
      cellLbl.fill = subheaderFill;
      cellLbl.border = thinBorder;

      sheet.mergeCells(r, colIn, r, colTotal);
      const cellVal = sheet.getCell(r, colIn);
      cellVal.value = item.val > 0 ? item.val : "-";
      cellVal.font = { name: "Arial", size: 9, bold: item.val > 0, color: { argb: "FF0F172A" } };
      cellVal.alignment = { horizontal: "center", vertical: "middle" };
      cellVal.border = thinBorder;
    });
  });

  return workbook;
}
