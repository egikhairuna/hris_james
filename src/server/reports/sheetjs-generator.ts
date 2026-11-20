// SheetJS Generator for Legacy BIFF8 (.xls) Attendance Reports
// Builds BIFF8 binary workbook using the official SheetJS tarball per docs/master-prompt.md.
// Governing Rule: R-02 (no em dashes)

import * as XLSX from "xlsx";
import { ReportDataset } from "./types";

function formatMinutesToDuration(minutes: number): string {
  if (minutes <= 0) return "0:00";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/**
 * Builds legacy BIFF8 buffer matching reference standard report structure.
 */
export function buildSheetJsBiff8Buffer(
  dataset: ReportDataset,
  includedSheets = {
    jadwalInfo: true,
    statAbsen: true,
    lapLogAbsen: true,
    exceptionStat: true,
    kartuLaporan: true,
  }
): Buffer {
  const wb = XLSX.utils.book_new();

  // -------------------------------------------------------------
  // Sheet 1: Jadwal Info
  // -------------------------------------------------------------
  if (includedSheets.jadwalInfo) {
    const rows: (string | number)[][] = [];

    // Row 0
    rows.push(["", "Laporan Jadwal"]);
    // Row 1
    const r1: (string | number)[] = ["Stat. Tgl", dataset.dateRangeStr];
    while (r1.length < 17) r1.push("");
    r1.push("Shift Khusus:25-Cuti, 26-Keluar, Null-Libur");
    rows.push(r1);

    // Row 2 & 3: Headers
    const h1: (string | number)[] = ["ID", "Nama", "Departemen", ...dataset.daysList.map((d) => d.day)];
    const h2: (string | number)[] = ["", "", "", ...dataset.daysList.map((d) => d.dayName)];
    rows.push(h1);
    rows.push(h2);

    // Data rows
    dataset.employees.forEach((emp) => {
      const dataRow: (string | number)[] = [
        emp.employee.pin,
        emp.employee.name,
        emp.employee.departmentName,
        ...emp.days.map((d) => d.scheduleCode || ""),
      ];
      rows.push(dataRow);
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!merges"] = [
      { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
      { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
      { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Jadwal Info");
  }

  // -------------------------------------------------------------
  // Sheet 2: Stat. Absen
  // -------------------------------------------------------------
  if (includedSheets.statAbsen) {
    const rows: (string | number)[][] = [];
    rows.push(["Lap. Statistik Absensi"]);
    rows.push(["Stat. Tgl", dataset.dateRangeStr]);

    // Row 2 & 3 Headers
    const h1: (string | number)[] = [
      "ID",
      "Nama",
      "Departemen",
      "Jam Kerja",
      "",
      "Terlambat",
      "",
      "Pulang Awal",
      "",
      "Lembur",
      "",
      "Hari Absen",
      "Keluar (Hari)",
      "Absen (Hari)",
      "AFL (Hari)",
      "Tambah item bayar",
      "",
      "",
      "Kurang Bayar",
      "",
      "",
      "Bayar Real",
      "Catatan",
    ];

    const h2: (string | number)[] = [
      "",
      "",
      "",
      "Normal",
      "Real",
      "Kali",
      "Min",
      "Kali",
      "Min",
      "HariKerja",
      "Libur",
      "",
      "",
      "",
      "",
      "Label",
      "Lembur",
      "Subsidi",
      "Terlambat/Cuti",
      "AFL",
      "Potong Bayar",
      "",
      "",
    ];

    rows.push(h1);
    rows.push(h2);

    dataset.employees.forEach((emp) => {
      rows.push([
        emp.employee.pin,
        emp.employee.name,
        emp.employee.departmentName,
        formatMinutesToDuration(emp.summary.normalWorkMinutes),
        formatMinutesToDuration(emp.summary.realWorkMinutes),
        emp.summary.lateCount,
        emp.summary.lateMinutes,
        emp.summary.earlyLeaveCount,
        emp.summary.earlyLeaveMinutes,
        "0:00",
        "0:00",
        `${emp.summary.scheduledDays}/${emp.summary.presentDays}`,
        emp.summary.keluarDays,
        emp.summary.absentDays,
        emp.summary.aflDays,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!merges"] = [
      { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
      { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
      { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
      { s: { r: 2, c: 3 }, e: { r: 2, c: 4 } },
      { s: { r: 2, c: 5 }, e: { r: 2, c: 6 } },
      { s: { r: 2, c: 7 }, e: { r: 2, c: 8 } },
      { s: { r: 2, c: 9 }, e: { r: 2, c: 10 } },
      { s: { r: 2, c: 11 }, e: { r: 3, c: 11 } },
      { s: { r: 2, c: 12 }, e: { r: 3, c: 12 } },
      { s: { r: 2, c: 13 }, e: { r: 3, c: 13 } },
      { s: { r: 2, c: 14 }, e: { r: 3, c: 14 } },
      { s: { r: 2, c: 15 }, e: { r: 2, c: 17 } },
      { s: { r: 2, c: 18 }, e: { r: 2, c: 20 } },
      { s: { r: 2, c: 21 }, e: { r: 3, c: 21 } },
      { s: { r: 2, c: 22 }, e: { r: 3, c: 22 } },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Stat. Absen");
  }

  // -------------------------------------------------------------
  // Sheet 3: Lap. Log Absen
  // -------------------------------------------------------------
  if (includedSheets.lapLogAbsen) {
    const rows: (string | number)[][] = [];
    rows.push(["Lap. Detail Absensi"]);
    rows.push([]);

    const r2: (string | number)[] = ["Waktu Absen", "", dataset.dateRangeStr];
    while (r2.length < 15) r2.push("");
    r2.push("Tabulasi", dataset.generatedAt);
    rows.push(r2);

    rows.push(["", "", "", ...dataset.daysList.map((d) => d.day)]);

    dataset.employees.forEach((emp) => {
      const hRow: (string | number)[] = [`ID: ${emp.employee.pin}`, "", ""];
      while (hRow.length < 3) hRow.push("");
      hRow.push(`Nama: ${emp.employee.name}`);
      while (hRow.length < 11) hRow.push("");
      hRow.push(`Dept.: ${emp.employee.departmentName}`);
      rows.push(hRow);

      const dRow: (string | number)[] = ["", "", "", ...emp.days.map((d) => d.allPunches.join("\n"))];
      rows.push(dRow);
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Lap. Log Absen");
  }

  // -------------------------------------------------------------
  // Sheet 4: Exception Stat.
  // -------------------------------------------------------------
  if (includedSheets.exceptionStat) {
    const rows: (string | number)[][] = [];
    rows.push(["Exc. Lap. Statistik"]);
    rows.push(["Stat. Tgl", dataset.dateRangeStr]);

    rows.push([
      "ID",
      "Nama",
      "Departemen",
      "Tgl",
      "Timezone I",
      "",
      "Timezone II",
      "",
      "Terlambat (Min)",
      "Pulang Awal (Min)",
      "Absen (Min)",
      "Total (Min)",
      "Catatan",
    ]);

    rows.push([
      "",
      "",
      "",
      "",
      "Masuk",
      "Keluar",
      "Masuk",
      "Keluar",
      "",
      "",
      "",
      "",
      "",
    ]);

    dataset.employees.forEach((emp) => {
      emp.days.forEach((d) => {
        const isException =
          d.lateMin > 0 ||
          d.earlyLeaveMin > 0 ||
          (d.status === "ABSENT" && d.scheduleCode !== "");

        if (isException) {
          let note = "";
          if (d.status === "ABSENT") note = "Absen";
          else if (d.lateMin > 0 && d.earlyLeaveMin > 0) note = "Terlambat & Pulang Awal";
          else if (d.lateMin > 0) note = "Terlambat";
          else if (d.earlyLeaveMin > 0) note = "Pulang Awal";
          else if (d.status === "INCOMPLETE") note = "1 Tap";

          rows.push([
            emp.employee.pin,
            emp.employee.name,
            emp.employee.departmentName,
            d.dateStr,
            d.firstIn || "",
            d.lastOut || "",
            "",
            "",
            d.lateMin,
            d.earlyLeaveMin,
            d.absentMin,
            d.lateMin + d.earlyLeaveMin + d.absentMin,
            note,
          ]);
        }
      });
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!merges"] = [
      { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
      { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
      { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
      { s: { r: 2, c: 3 }, e: { r: 3, c: 3 } },
      { s: { r: 2, c: 4 }, e: { r: 2, c: 5 } },
      { s: { r: 2, c: 6 }, e: { r: 2, c: 7 } },
      { s: { r: 2, c: 8 }, e: { r: 3, c: 8 } },
      { s: { r: 2, c: 9 }, e: { r: 3, c: 9 } },
      { s: { r: 2, c: 10 }, e: { r: 3, c: 10 } },
      { s: { r: 2, c: 11 }, e: { r: 3, c: 11 } },
      { s: { r: 2, c: 12 }, e: { r: 3, c: 12 } },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Exception Stat.");
  }

  // -------------------------------------------------------------
  // Sheets 5..N: Kartu Laporan (3 employees per sheet)
  // -------------------------------------------------------------
  if (includedSheets.kartuLaporan) {
    const chunkSize = 3;
    for (let i = 0; i < dataset.employees.length; i += chunkSize) {
      const chunk = dataset.employees.slice(i, i + chunkSize);
      const sheetName = chunk.map((e) => e.employee.pin).join(".").slice(0, 31);

      const rows: (string | number)[][] = [];
      // Initialize rows grid
      const totalRows = 8 + dataset.daysList.length;
      for (let r = 0; r < totalRows; r++) {
        rows.push(new Array(chunk.length * 15).fill(""));
      }

      chunk.forEach((emp, slotIdx) => {
        const base = slotIdx * 15;

        // Info Header Block
        rows[0][base] = "Dept.:";
        rows[0][base + 1] = emp.employee.departmentName;
        rows[0][base + 6] = "Nama:";
        rows[0][base + 7] = emp.employee.name;

        rows[1][base] = "Tgl:";
        rows[1][base + 1] = dataset.dateRangeStr;
        rows[1][base + 6] = "ID:";
        rows[1][base + 7] = emp.employee.pin;

        // Summary Header Row 3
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
          rows[3][base + shIdx] = sh;
        });

        // Summary Values Row 4
        const sumValues = [
          emp.summary.absentDays,
          emp.summary.aflDays,
          emp.summary.keluarDays,
          emp.summary.presentDays,
          "0:00",
          "0:00",
          emp.summary.lateCount,
          emp.summary.lateMinutes,
          emp.summary.earlyLeaveCount,
          emp.summary.earlyLeaveMinutes,
        ];
        sumValues.forEach((sv, svIdx) => {
          rows[4][base + svIdx] = sv;
        });

        // Daily table Header Row 6
        rows[6][base] = "Minggu Tgl";
        rows[6][base + 1] = "Timezone I (Masuk)";
        rows[6][base + 2] = "Timezone I (Keluar)";
        rows[6][base + 3] = "Timezone II (Masuk)";
        rows[6][base + 4] = "Timezone II (Keluar)";

        // Daily Rows
        emp.days.forEach((d, dIdx) => {
          const rIndex = 7 + dIdx;
          rows[rIndex][base] = `${String(d.day).padStart(2, "0")} ${d.dayName}`;

          if (d.status === "ABSENT" && d.scheduleCode !== "") {
            rows[rIndex][base + 1] = "Absen";
          } else {
            rows[rIndex][base + 1] = d.firstIn || "";
            rows[rIndex][base + 2] = d.lastOut || "";
          }
        });
      });

      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }
  }

  return XLSX.write(wb, { bookType: "biff8", type: "buffer" }) as Buffer;
}
