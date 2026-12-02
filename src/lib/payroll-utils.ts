// Pure Payroll Utilities for Bulk CSV Import, Auto Attendance Math, and WhatsApp Slip Formatting
// Governing Rule: R-02 (no em dashes)

export const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ags",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export const FULL_MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function parseBankAndAccount(bankAccount: string | null | undefined): {
  bank: string;
  accountNo: string;
} {
  if (!bankAccount || !bankAccount.trim()) {
    return { bank: "", accountNo: "" };
  }
  const cleaned = bankAccount.trim().replace(/\s*-\s*/g, " ");
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    // Check if first token is bank name (letters) and rest is account number
    if (/^[A-Za-z]+$/.test(parts[0])) {
      return { bank: parts[0].toUpperCase(), accountNo: parts.slice(1).join("") };
    }
    // Or account number first, bank last
    if (/^[A-Za-z]+$/.test(parts[parts.length - 1])) {
      return {
        bank: parts[parts.length - 1].toUpperCase(),
        accountNo: parts.slice(0, -1).join(""),
      };
    }
  }
  return { bank: "", accountNo: cleaned };
}

export function formatWaVal(val: number): string {
  if (!val || val <= 0) return "-".padStart(10);
  return new Intl.NumberFormat("id-ID").format(Math.round(val)).padStart(10);
}

export interface WhatsAppSlipParams {
  year: number;
  month: number;
  employeeNo: string;
  employeeName: string;
  bankAccount?: string | null;
  isAttendanceExempt: boolean;
  baseSalary: number;
  overtimePay: number;
  deductionAbsent: number;
  deductionLoan: number;
  deductionSavings: number;
  remainingLoan: number;
  totalSavings: number;
  netTotal: number;
  presentDays: number;
  sickDays: number;
  overtimeDays: number;
  absentDays: number; // includes Izin (Izin = Absen)
  lateDays: number;
  notes?: string | null;
}

export function buildWhatsAppSlipText(p: WhatsAppSlipParams): string {
  const mStr = SHORT_MONTH_NAMES[p.month - 1] || "Jan";
  const line1 = `${mStr} ${p.year}`;
  const bankPart = p.bankAccount?.trim() ? ` - ${p.bankAccount.trim()}` : "";
  const line2 = `${p.employeeNo} - ${p.employeeName}${bankPart}`;

  // Align every colon strictly at column 17 (longest label: "Kurang Jam/Telat" = 16 chars)
  const row = (label: string, value: string) => `${label.padEnd(16)} : ${value}`;

  const lineGaji = row("Gaji", formatWaVal(p.baseSalary));
  const lineLembur = row("Lembur", formatWaVal(p.overtimePay));

  const linePotAbsen = row("Pot Absen", formatWaVal(p.deductionAbsent));
  const linePotPinjaman = row("Pot Pinjaman", formatWaVal(p.deductionLoan));
  const linePotTabungan = row("Pot Tabungan", formatWaVal(p.deductionSavings));

  const lineSisaTunggakan = row("Sisa Tunggakan", formatWaVal(p.remainingLoan));
  const lineTotalTabungan = row("Total Tabungan", formatWaVal(p.totalSavings));

  const lineGajiBersih = row("Gaji Bersih", formatWaVal(p.netTotal));

  // Attendance-exempt employees (Founders/Executives): all attendance lines render as "-"
  const lineMasuk = row(
    "Masuk",
    p.isAttendanceExempt || p.presentDays <= 0 ? "-" : String(p.presentDays)
  );
  const lineSakit = row(
    "Sakit",
    p.isAttendanceExempt || p.sickDays <= 0 ? "-" : String(p.sickDays)
  );
  const lineLemburHari = row(
    "Lembur",
    p.isAttendanceExempt || p.overtimeDays <= 0 ? "-" : `${p.overtimeDays} hari`
  );
  const lineAbsen = row(
    "Absen",
    p.isAttendanceExempt || p.absentDays <= 0 ? "-" : String(p.absentDays)
  );
  const lineKurangJam = row(
    "Kurang Jam/Telat",
    p.isAttendanceExempt || p.lateDays <= 0 ? "-" : `${p.lateDays} hari`
  );

  const lineCatatan = row("Catatan", p.notes?.trim() || "-");

  const body = [
    line1,
    line2,
    "",
    lineGaji,
    lineLembur,
    "",
    linePotAbsen,
    linePotPinjaman,
    linePotTabungan,
    "",
    lineSisaTunggakan,
    lineTotalTabungan,
    "",
    lineGajiBersih,
    "",
    lineMasuk,
    lineSakit,
    lineLemburHari,
    lineAbsen,
    lineKurangJam,
    "",
    lineCatatan,
  ].join("\n");

  // Wrap in WhatsApp triple backticks so WhatsApp renders fixed-width monospace font
  return "```\n" + body + "\n```";
}

export interface ComputedPayrollAmounts {
  dailyRate: number;
  overtimePay: number;
  deductionAbsent: number;
  grossTotal: number;
  deductionTotal: number;
  netTotal: number;
}

export function computePayrollAmounts(params: {
  baseSalary: number;
  workingDays: number;
  overtimeDays: number;
  absentDays: number; // Mangkir + Izin
  deductionLoan: number;
  deductionSavings: number;
  isAttendanceExempt: boolean;
  overrideOvertimePay?: number | null;
  overrideDeductionAbsent?: number | null;
}): ComputedPayrollAmounts {
  const dailyRate =
    params.workingDays > 0 && params.baseSalary > 0
      ? Math.round(params.baseSalary / params.workingDays)
      : 0;

  const overtimePay =
    params.overrideOvertimePay !== undefined && params.overrideOvertimePay !== null
      ? Math.max(0, Math.round(params.overrideOvertimePay))
      : params.isAttendanceExempt
      ? 0
      : Math.round(params.overtimeDays * dailyRate);

  const deductionAbsent =
    params.overrideDeductionAbsent !== undefined && params.overrideDeductionAbsent !== null
      ? Math.max(0, Math.round(params.overrideDeductionAbsent))
      : params.isAttendanceExempt
      ? 0
      : Math.round(params.absentDays * dailyRate);

  // Bruto = Gaji Pokok - Potongan Absen + Lembur (matching company Excel sheet)
  const grossTotal = Math.max(0, Math.round(params.baseSalary - deductionAbsent + overtimePay));
  const deductionTotal = Math.round(deductionAbsent + params.deductionLoan + params.deductionSavings);
  const netTotal = Math.max(0, Math.round(grossTotal - params.deductionLoan - params.deductionSavings));

  return {
    dailyRate,
    overtimePay,
    deductionAbsent,
    grossTotal,
    deductionTotal,
    netTotal,
  };
}

export interface ParsedPayrollCsvRow {
  lineNumber: number;
  nik: string;
  name: string;
  rekening: string;
  bank: string;
  baseSalary: number;
  deductionLoan: number;
  deductionSavings: number;
  remainingLoan: number;
  totalSavings: number;
  notes: string;
}

/**
 * Parses a numeric cell value from Indonesian/English Excel exports (e.g. "3.500.000", "3,500,000", "Rp 3.500.000", "-").
 */
export function parseMoneyCell(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || trimmed === "Rp-" || trimmed === "Rp -") return 0;
  const digitsOnly = trimmed.replace(/[^0-9]/g, "");
  return digitsOnly ? parseInt(digitsOnly, 10) : 0;
}

function splitCsvLine(line: string, delimiter: "," | ";"): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Parses bulk payroll CSV supporting both comma and semicolon delimiters.
 */
export function parsePayrollCsv(csvText: string): ParsedPayrollCsvRow[] {
  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0);

  if (rawLines.length < 2) return [];

  const headerLine = rawLines[0];
  const semicolonCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter: "," | ";" = semicolonCount > commaCount ? ";" : ",";

  const headers = splitCsvLine(headerLine, delimiter).map(normalizeHeader);

  const findCol = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.indexOf(alias);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxNik = findCol(["nik", "nomorinduk", "employeeno", "noinduk"]);
  const idxNama = findCol(["nama", "name", "namapegawai", "namakaryawan"]);
  const idxRekening = findCol(["rekening", "norekening", "account", "accountno"]);
  const idxBank = findCol(["bank"]);
  const idxGaji = findCol(["gajipokok", "gajiterakhir", "gaji", "basesalary"]);
  const idxPotUtang = findCol(["potutang", "potpinjaman", "potonganutang", "potonganpinjaman", "utang", "pinjaman"]);
  const idxPotTab = findCol(["pottabungan", "pottab", "potongantabungan"]);
  const idxSisaTunggakan = findCol(["sisatunggakan", "tunggakan", "sisautang", "sisapinjaman"]);
  const idxTotalTab = findCol(["totaltabungan", "tab", "tabungan"]);
  const idxCatatan = findCol(["catatan", "cat", "notes", "keterangan"]);

  const rows: ParsedPayrollCsvRow[] = [];

  for (let i = 1; i < rawLines.length; i++) {
    const cols = splitCsvLine(rawLines[i], delimiter);
    const nik = idxNik >= 0 ? (cols[idxNik] || "").trim() : "";
    const name = idxNama >= 0 ? (cols[idxNama] || "").trim() : "";

    if (!nik && !name) continue;

    rows.push({
      lineNumber: i + 1,
      nik,
      name,
      rekening: idxRekening >= 0 ? (cols[idxRekening] || "").trim() : "",
      bank: idxBank >= 0 ? (cols[idxBank] || "").trim() : "",
      baseSalary: idxGaji >= 0 ? parseMoneyCell(cols[idxGaji]) : 0,
      deductionLoan: idxPotUtang >= 0 ? parseMoneyCell(cols[idxPotUtang]) : 0,
      deductionSavings: idxPotTab >= 0 ? parseMoneyCell(cols[idxPotTab]) : 0,
      remainingLoan: idxSisaTunggakan >= 0 ? parseMoneyCell(cols[idxSisaTunggakan]) : 0,
      totalSavings: idxTotalTab >= 0 ? parseMoneyCell(cols[idxTotalTab]) : 0,
      notes: idxCatatan >= 0 ? (cols[idxCatatan] || "").trim() : "",
    });
  }

  return rows;
}
