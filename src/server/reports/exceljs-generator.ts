// ExcelJS Workbook Generator for High-Fidelity XLSX Attendance Reports
// Reproduces exact layout, headers, cell merges, and formatting from docs/export-spec.md.
// Governing Rule: R-02 (no em dashes)

import ExcelJS from "exceljs";
import { ReportDataset } from "./types";

function formatMinutesToDuration(minutes: number): string {
  if (minutes <= 0) return "0:00";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

const headerFill: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF1F5F9" }, // Slate 100
};

const borderThin: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE2E8F0" } },
  left: { style: "thin", color: { argb: "FFE2E8F0" } },
  bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
  right: { style: "thin", color: { argb: "FFE2E8F0" } },
};

/**
 * Builds full multi-sheet ExcelJS workbook matching reference standard report.
 */
export async function buildExcelJsWorkbook(
  dataset: ReportDataset,
  includedSheets = {
    jadwalInfo: true,
    statAbsen: true,
    lapLogAbsen: true,
    exceptionStat: true,
    kartuLaporan: true,
  }
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Absensi HR System";
  wb.created = new Date();

  // -------------------------------------------------------------
  // Sheet 1: Jadwal Info (Laporan Jadwal)
  // -------------------------------------------------------------
  if (includedSheets.jadwalInfo) {
    const ws = wb.addWorksheet("Jadwal Info", {
      views: [{ state: "frozen", xSplit: 3, ySplit: 4 }],
    });

    // Row 1: Title
    ws.getCell("B1").value = "Laporan Jadwal";
    ws.getCell("B1").font = { name: "Arial", size: 12, bold: true };

    // Row 2: Range & Legend
    ws.getCell("A2").value = "Stat. Tgl";
    ws.getCell("A2").font = { name: "Arial", size: 9, bold: true };
    ws.getCell("B2").value = dataset.dateRangeStr;
    ws.getCell("B2").font = { name: "Arial", size: 9 };
    ws.getCell("R2").value = "Shift Khusus:25-Cuti, 26-Keluar, Null-Libur";
    ws.getCell("R2").font = { name: "Arial", size: 9, italic: true };

    // Row 3: Primary Header
    ws.getCell("A3").value = "ID";
    ws.getCell("B3").value = "Nama";
    ws.getCell("C3").value = "Departemen";

    dataset.daysList.forEach((d, idx) => {
      const colNum = 4 + idx;
      ws.getRow(3).getCell(colNum).value = d.day;
      ws.getRow(4).getCell(colNum).value = d.dayName;
    });

    ws.mergeCells("A3:A4");
    ws.mergeCells("B3:B4");
    ws.mergeCells("C3:C4");

    // Style Header Rows
    [3, 4].forEach((rowNum) => {
      const row = ws.getRow(rowNum);
      row.font = { name: "Arial", size: 9, bold: true };
      row.alignment = { vertical: "middle", horizontal: "center" };
      row.height = 20;
      for (let c = 1; c <= 3 + dataset.daysList.length; c++) {
        const cell = row.getCell(c);
        cell.fill = headerFill;
        cell.border = borderThin;
      }
    });

    // Data Rows
    dataset.employees.forEach((empRec, empIdx) => {
      const rowNum = 5 + empIdx;
      const row = ws.getRow(rowNum);
      row.height = 18;

      row.getCell(1).value = empRec.employee.pin;
      row.getCell(1).alignment = { horizontal: "center" };
      row.getCell(2).value = empRec.employee.name;
      row.getCell(3).value = empRec.employee.departmentName;

      empRec.days.forEach((d, dIdx) => {
        const cell = row.getCell(4 + dIdx);
        cell.value = d.scheduleCode || "";
        cell.alignment = { horizontal: "center" };
      });

      for (let c = 1; c <= 3 + dataset.daysList.length; c++) {
        row.getCell(c).border = borderThin;
        row.getCell(c).font = { name: "Arial", size: 9 };
      }
    });

    // Column Widths
    ws.getColumn(1).width = 12;
    ws.getColumn(2).width = 24;
    ws.getColumn(3).width = 16;
    for (let c = 4; c <= 3 + dataset.daysList.length; c++) {
      ws.getColumn(c).width = 5.5;
    }
  }

  // -------------------------------------------------------------
  // Sheet 2: Stat. Absen (Lap. Statistik Absensi)
  // -------------------------------------------------------------
  if (includedSheets.statAbsen) {
    const ws = wb.addWorksheet("Stat. Absen", {
      views: [{ state: "frozen", xSplit: 3, ySplit: 4 }],
    });

    // Row 1: Title
    ws.getCell("A1").value = "Lap. Statistik Absensi";
    ws.getCell("A1").font = { name: "Arial", size: 12, bold: true };

    // Row 2: Range
    ws.getCell("A2").value = "Stat. Tgl";
    ws.getCell("A2").font = { name: "Arial", size: 9, bold: true };
    ws.getCell("B2").value = dataset.dateRangeStr;
    ws.getCell("B2").font = { name: "Arial", size: 9 };

    // Row 3 & 4: Grouped Headers
    ws.getCell("A3").value = "ID";
    ws.getCell("B3").value = "Nama";
    ws.getCell("C3").value = "Departemen";
    ws.getCell("D3").value = "Jam Kerja";
    ws.getCell("F3").value = "Terlambat";
    ws.getCell("H3").value = "Pulang Awal";
    ws.getCell("J3").value = "Lembur";
    ws.getCell("L3").value = "Hari Absen";
    ws.getCell("M3").value = "Keluar (Hari)";
    ws.getCell("N3").value = "Absen (Hari)";
    ws.getCell("O3").value = "AFL (Hari)";
    ws.getCell("P3").value = "Tambah item bayar";
    ws.getCell("S3").value = "Kurang Bayar";
    ws.getCell("V3").value = "Bayar Real";
    ws.getCell("W3").value = "Catatan";

    // Row 4: Subheaders
    ws.getCell("D4").value = "Normal";
    ws.getCell("E4").value = "Real";
    ws.getCell("F4").value = "Kali";
    ws.getCell("G4").value = "Min";
    ws.getCell("H4").value = "Kali";
    ws.getCell("I4").value = "Min";
    ws.getCell("J4").value = "HariKerja";
    ws.getCell("K4").value = "Libur";
    ws.getCell("P4").value = "Label";
    ws.getCell("Q4").value = "Lembur";
    ws.getCell("R4").value = "Subsidi";
    ws.getCell("S4").value = "Terlambat/Cuti";
    ws.getCell("T4").value = "AFL";
    ws.getCell("U4").value = "Potong Bayar";

    // Merges
    ws.mergeCells("A3:A4");
    ws.mergeCells("B3:B4");
    ws.mergeCells("C3:C4");
    ws.mergeCells("D3:E3");
    ws.mergeCells("F3:G3");
    ws.mergeCells("H3:I3");
    ws.mergeCells("J3:K3");
    ws.mergeCells("L3:L4");
    ws.mergeCells("M3:M4");
    ws.mergeCells("N3:N4");
    ws.mergeCells("O3:O4");
    ws.mergeCells("P3:R3");
    ws.mergeCells("S3:U3");
    ws.mergeCells("V3:V4");
    ws.mergeCells("W3:W4");

    [3, 4].forEach((rowNum) => {
      const row = ws.getRow(rowNum);
      row.font = { name: "Arial", size: 9, bold: true };
      row.alignment = { vertical: "middle", horizontal: "center" };
      row.height = 20;
      for (let c = 1; c <= 23; c++) {
        const cell = row.getCell(c);
        cell.fill = headerFill;
        cell.border = borderThin;
      }
    });

    // Data Rows
    dataset.employees.forEach((empRec, empIdx) => {
      const rowNum = 5 + empIdx;
      const row = ws.getRow(rowNum);
      row.height = 18;

      row.getCell(1).value = empRec.employee.pin;
      row.getCell(1).alignment = { horizontal: "center" };
      row.getCell(2).value = empRec.employee.name;
      row.getCell(3).value = empRec.employee.departmentName;
      row.getCell(4).value = formatMinutesToDuration(empRec.summary.normalWorkMinutes);
      row.getCell(5).value = formatMinutesToDuration(empRec.summary.realWorkMinutes);
      row.getCell(6).value = empRec.summary.lateCount;
      row.getCell(7).value = empRec.summary.lateMinutes;
      row.getCell(8).value = empRec.summary.earlyLeaveCount;
      row.getCell(9).value = empRec.summary.earlyLeaveMinutes;
      row.getCell(10).value = "0:00";
      row.getCell(11).value = "0:00";
      row.getCell(12).value = `${empRec.summary.scheduledDays}/${empRec.summary.presentDays}`;
      row.getCell(13).value = empRec.summary.keluarDays;
      row.getCell(14).value = empRec.summary.absentDays;
      row.getCell(15).value = empRec.summary.aflDays;
      row.getCell(16).value = "";
      row.getCell(17).value = "";
      row.getCell(18).value = "";
      row.getCell(19).value = "";
      row.getCell(20).value = "";
      row.getCell(21).value = "";
      row.getCell(22).value = "";
      row.getCell(23).value = "";

      for (let c = 1; c <= 23; c++) {
        row.getCell(c).border = borderThin;
        row.getCell(c).font = { name: "Arial", size: 9 };
      }
    });

    // Widths
    ws.getColumn(1).width = 12;
    ws.getColumn(2).width = 24;
    ws.getColumn(3).width = 16;
    for (let c = 4; c <= 23; c++) {
      ws.getColumn(c).width = 11;
    }
  }

  // -------------------------------------------------------------
  // Sheet 3: Lap. Log Absen (Lap. Detail Absensi)
  // -------------------------------------------------------------
  if (includedSheets.lapLogAbsen) {
    const ws = wb.addWorksheet("Lap. Log Absen", {
      views: [{ state: "frozen", xSplit: 3, ySplit: 4 }],
    });

    ws.getCell("A1").value = "Lap. Detail Absensi";
    ws.getCell("A1").font = { name: "Arial", size: 12, bold: true };

    ws.getCell("A3").value = "Waktu Absen";
    ws.getCell("C3").value = dataset.dateRangeStr;
    ws.getCell("P3").value = "Tabulasi";
    ws.getCell("Q3").value = dataset.generatedAt;

    // Day numbers header
    dataset.daysList.forEach((d, idx) => {
      ws.getRow(4).getCell(4 + idx).value = d.day;
    });

    const hRow = ws.getRow(4);
    hRow.font = { name: "Arial", size: 9, bold: true };
    hRow.alignment = { horizontal: "center" };
    hRow.height = 20;
    for (let c = 4; c <= 3 + dataset.daysList.length; c++) {
      hRow.getCell(c).fill = headerFill;
      hRow.getCell(c).border = borderThin;
    }

    let currentRow = 5;
    dataset.employees.forEach((empRec) => {
      // Header row
      const rHeader = ws.getRow(currentRow);
      rHeader.getCell(1).value = `ID: ${empRec.employee.pin}`;
      rHeader.getCell(4).value = `Nama: ${empRec.employee.name}`;
      rHeader.getCell(12).value = `Dept.: ${empRec.employee.departmentName}`;
      rHeader.font = { name: "Arial", size: 9, bold: true };
      rHeader.height = 18;

      // Data row with wrapped times
      const rData = ws.getRow(currentRow + 1);
      rData.height = 36;
      empRec.days.forEach((d, dIdx) => {
        const cell = rData.getCell(4 + dIdx);
        cell.value = d.allPunches.join("\n");
        cell.alignment = { wrapText: true, vertical: "top", horizontal: "center" };
        cell.border = borderThin;
        cell.font = { name: "Arial", size: 8 };
      });

      currentRow += 2;
    });

    ws.getColumn(1).width = 14;
    ws.getColumn(2).width = 10;
    ws.getColumn(3).width = 10;
    for (let c = 4; c <= 3 + dataset.daysList.length; c++) {
      ws.getColumn(c).width = 8;
    }
  }

  // -------------------------------------------------------------
  // Sheet 4: Exception Stat. (Exc. Lap. Statistik)
  // -------------------------------------------------------------
  if (includedSheets.exceptionStat) {
    const ws = wb.addWorksheet("Exception Stat.");

    ws.getCell("A1").value = "Exc. Lap. Statistik";
    ws.getCell("A1").font = { name: "Arial", size: 12, bold: true };

    ws.getCell("A2").value = "Stat. Tgl";
    ws.getCell("B2").value = dataset.dateRangeStr;

    // Headers
    ws.getCell("A3").value = "ID";
    ws.getCell("B3").value = "Nama";
    ws.getCell("C3").value = "Departemen";
    ws.getCell("D3").value = "Tgl";
    ws.getCell("E3").value = "Timezone I";
    ws.getCell("G3").value = "Timezone II";
    ws.getCell("I3").value = "Terlambat (Min)";
    ws.getCell("J3").value = "Pulang Awal (Min)";
    ws.getCell("K3").value = "Absen (Min)";
    ws.getCell("L3").value = "Total (Min)";
    ws.getCell("M3").value = "Catatan";

    ws.getCell("E4").value = "Masuk";
    ws.getCell("F4").value = "Keluar";
    ws.getCell("G4").value = "Masuk";
    ws.getCell("H4").value = "Keluar";

    ws.mergeCells("A3:A4");
    ws.mergeCells("B3:B4");
    ws.mergeCells("C3:C4");
    ws.mergeCells("D3:D4");
    ws.mergeCells("E3:F3");
    ws.mergeCells("G3:H3");
    ws.mergeCells("I3:I4");
    ws.mergeCells("J3:J4");
    ws.mergeCells("K3:K4");
    ws.mergeCells("L3:L4");
    ws.mergeCells("M3:M4");

    [3, 4].forEach((rowNum) => {
      const row = ws.getRow(rowNum);
      row.font = { name: "Arial", size: 9, bold: true };
      row.alignment = { vertical: "middle", horizontal: "center" };
      row.height = 20;
      for (let c = 1; c <= 13; c++) {
        row.getCell(c).fill = headerFill;
        row.getCell(c).border = borderThin;
      }
    });

    let exRowIndex = 5;
    dataset.employees.forEach((empRec) => {
      empRec.days.forEach((d) => {
        const isException =
          d.lateMin > 0 ||
          d.earlyLeaveMin > 0 ||
          (d.status === "ABSENT" && d.scheduleCode !== "");

        if (isException) {
          const row = ws.getRow(exRowIndex);
          row.height = 18;

          row.getCell(1).value = empRec.employee.pin;
          row.getCell(2).value = empRec.employee.name;
          row.getCell(3).value = empRec.employee.departmentName;
          row.getCell(4).value = d.dateStr;
          row.getCell(5).value = d.firstIn || "";
          row.getCell(6).value = d.lastOut || "";
          row.getCell(7).value = "";
          row.getCell(8).value = "";
          row.getCell(9).value = d.lateMin;
          row.getCell(10).value = d.earlyLeaveMin;
          row.getCell(11).value = d.absentMin;
          row.getCell(12).value = d.lateMin + d.earlyLeaveMin + d.absentMin;

          let note = "";
          if (d.status === "ABSENT") note = "Absen";
          else if (d.lateMin > 0 && d.earlyLeaveMin > 0) note = "Terlambat & Pulang Awal";
          else if (d.lateMin > 0) note = "Terlambat";
          else if (d.earlyLeaveMin > 0) note = "Pulang Awal";
          else if (d.status === "INCOMPLETE") note = "1 Tap";

          row.getCell(13).value = note;

          for (let c = 1; c <= 13; c++) {
            row.getCell(c).border = borderThin;
            row.getCell(c).font = { name: "Arial", size: 9 };
          }

          exRowIndex++;
        }
      });
    });

    ws.getColumn(1).width = 12;
    ws.getColumn(2).width = 24;
    ws.getColumn(3).width = 16;
    ws.getColumn(4).width = 12;
    for (let c = 5; c <= 13; c++) {
      ws.getColumn(c).width = 12;
    }
  }

  // -------------------------------------------------------------
  // Sheets 5..N: Kartu Laporan (3 employees per sheet)
  // -------------------------------------------------------------
  if (includedSheets.kartuLaporan) {
    const chunkSize = 3;
    for (let i = 0; i < dataset.employees.length; i += chunkSize) {
      const chunk = dataset.employees.slice(i, i + chunkSize);
      const sheetName = chunk.map((e) => e.employee.pin).join(".");

      const ws = wb.addWorksheet(sheetName.slice(0, 31)); // Cap sheet name at 31 chars

      chunk.forEach((empRec, empSlot) => {
        const baseCol = empSlot * 15 + 1; // 1, 16, 31

        // Info Header Block
        ws.getRow(1).getCell(baseCol).value = "Dept.:";
        ws.getRow(1).getCell(baseCol + 1).value = empRec.employee.departmentName;
        ws.getRow(1).getCell(baseCol + 6).value = "Nama:";
        ws.getRow(1).getCell(baseCol + 7).value = empRec.employee.name;

        ws.getRow(2).getCell(baseCol).value = "Tgl:";
        ws.getRow(2).getCell(baseCol + 1).value = dataset.dateRangeStr;
        ws.getRow(2).getCell(baseCol + 6).value = "ID:";
        ws.getRow(2).getCell(baseCol + 7).value = empRec.employee.pin;

        // Summary Header Row 4
        const sumHeaders = [
          "Absen (Hari)",
          "AFL (Hari)",
          "Keluar (Hari)",
          "Masuk",
          "Lembur(H) Workday",
          "Lembur(H) Holiday",
          "Terlambat (Kali)",
          "Terlambat (Min)",
          "Pulang Awal (Kali)",
          "Pulang Awal (Min)",
        ];
        sumHeaders.forEach((sh, shIdx) => {
          ws.getRow(4).getCell(baseCol + shIdx).value = sh;
        });

        // Summary Values Row 5
        const sumValues = [
          empRec.summary.absentDays,
          empRec.summary.aflDays,
          empRec.summary.keluarDays,
          empRec.summary.presentDays,
          "0:00",
          "0:00",
          empRec.summary.lateCount,
          empRec.summary.lateMinutes,
          empRec.summary.earlyLeaveCount,
          empRec.summary.earlyLeaveMinutes,
        ];
        sumValues.forEach((sv, svIdx) => {
          ws.getRow(5).getCell(baseCol + svIdx).value = sv;
        });

        // Daily Punch Table Header Row 7
        ws.getRow(7).getCell(baseCol).value = "Minggu Tgl";
        ws.getRow(7).getCell(baseCol + 1).value = "Timezone I (Masuk)";
        ws.getRow(7).getCell(baseCol + 2).value = "Timezone I (Keluar)";
        ws.getRow(7).getCell(baseCol + 3).value = "Timezone II (Masuk)";
        ws.getRow(7).getCell(baseCol + 4).value = "Timezone II (Keluar)";

        // Daily Rows
        empRec.days.forEach((d, dIdx) => {
          const rowNum = 8 + dIdx;
          const row = ws.getRow(rowNum);
          row.getCell(baseCol).value = `${String(d.day).padStart(2, "0")} ${d.dayName}`;

          if (d.status === "ABSENT" && d.scheduleCode !== "") {
            row.getCell(baseCol + 1).value = "Absen";
          } else {
            row.getCell(baseCol + 1).value = d.firstIn || "";
            row.getCell(baseCol + 2).value = d.lastOut || "";
          }

          for (let c = 0; c < 5; c++) {
            row.getCell(baseCol + c).border = borderThin;
            row.getCell(baseCol + c).font = { name: "Arial", size: 8 };
          }
        });
      });
    }
  }

  return wb;
}
