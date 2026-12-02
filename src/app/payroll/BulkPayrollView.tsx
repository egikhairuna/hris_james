"use client";

// Bulk Payroll Table View (Excel-style) with CSV Template Download, CSV Import Preview,
// Automatic Attendance & Overtime Math, Per-Row WhatsApp Copy, and Quick Single-Row Edit Modal.
// Governing Rule: R-02 (no em dashes)

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BulkPayrollDataResult,
  BulkPayrollRow,
  bulkSavePayrollRecords,
  getBulkPayrollData,
} from "./actions";
import {
  buildWhatsAppSlipText,
  computePayrollAmounts,
  FULL_MONTH_NAMES,
  parsePayrollCsv,
} from "@/lib/payroll-utils";

interface BulkPayrollViewProps {
  initialData: BulkPayrollDataResult;
}

function formatNum(val: number): string {
  if (!val || val === 0) return "-";
  return new Intl.NumberFormat("id-ID").format(Math.round(val));
}

function formatRp(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Math.round(val || 0));
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseDigits(str: string): number {
  const clean = str.replace(/\D/g, "");
  return clean ? parseInt(clean, 10) : 0;
}

export function BulkPayrollView({ initialData }: BulkPayrollViewProps) {
  const router = useRouter();
  const [data, setData] = useState<BulkPayrollDataResult>(initialData);
  const [year, setYear] = useState<number>(initialData.year);
  const [month, setMonth] = useState<number>(initialData.month);
  const [search, setSearch] = useState("");
  const [isPending, startTransition] = useTransition();

  // Track which employee rows have been copied in this session
  const [copiedIds, setCopiedIds] = useState<Record<string, boolean>>({});
  const [justCopiedId, setJustCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // CSV file input ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single-row Edit Modal state
  const [editRow, setEditRow] = useState<BulkPayrollRow | null>(null);
  const [editBaseSalary, setEditBaseSalary] = useState(0);
  const [editPotUtang, setEditPotUtang] = useState(0);
  const [editPotTab, setEditPotTab] = useState(0);
  const [editSisaTunggakan, setEditSisaTunggakan] = useState(0);
  const [editTotalTab, setEditTotalTab] = useState(0);
  const [editNotes, setEditNotes] = useState("");
  const [editPresentDays, setEditPresentDays] = useState(0);
  const [editSickDays, setEditSickDays] = useState(0);
  const [editOvertimeDays, setEditOvertimeDays] = useState(0);
  const [editAbsentDays, setEditAbsentDays] = useState(0);
  const [editLateDays, setEditLateDays] = useState(0);
  const [editOverrideEnabled, setEditOverrideEnabled] = useState(false);
  const [editOvertimePay, setEditOvertimePay] = useState(0);
  const [editPotAbsen, setEditPotAbsen] = useState(0);
  const [editSaving, setEditSaving] = useState(false);

  const periodLabel = `${FULL_MONTH_NAMES[month - 1]} ${year}`;

  const handlePeriodChange = (nextYear: number, nextMonth: number) => {
    setYear(nextYear);
    setMonth(nextMonth);
    setFeedback(null);
    setCopiedIds({});
    router.push(`/payroll?year=${nextYear}&month=${nextMonth}`);
    startTransition(async () => {
      const refreshed = await getBulkPayrollData({ year: nextYear, month: nextMonth });
      setData(refreshed);
    });
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.nik.toLowerCase().includes(q) ||
        r.departmentName.toLowerCase().includes(q)
    );
  }, [data.rows, search]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.baseSalary += r.baseSalary;
        acc.deductionAbsent += r.deductionAbsent;
        acc.overtimePay += r.overtimePay;
        acc.grossTotal += r.grossTotal;
        acc.deductionLoan += r.deductionLoan;
        acc.deductionSavings += r.deductionSavings;
        acc.deductionTotal += r.deductionTotal;
        acc.netTotal += r.netTotal;
        if (r.hasSavedRecord) acc.savedCount += 1;
        return acc;
      },
      {
        baseSalary: 0,
        deductionAbsent: 0,
        overtimePay: 0,
        grossTotal: 0,
        deductionLoan: 0,
        deductionSavings: 0,
        deductionTotal: 0,
        netTotal: 0,
        savedCount: 0,
      }
    );
  }, [filteredRows]);

  // Download 10-column CSV template prefilled with current or previous month financials
  const handleDownloadTemplateCsv = () => {
    const headers = [
      "NIK",
      "Nama",
      "Rekening",
      "Bank",
      "Gaji_Pokok",
      "Pot_Utang",
      "Pot_Tabungan",
      "Sisa_Tunggakan",
      "Total_Tabungan",
      "Catatan",
    ];

    const lines = [headers.join(",")];
    for (const r of data.rows) {
      const gaji = r.hasSavedRecord ? r.baseSalary : r.prevBaseSalary;
      const potUtang = r.hasSavedRecord ? r.deductionLoan : 0;
      const potTab = r.hasSavedRecord ? r.deductionSavings : r.prevDeductionSavings;
      const sisa = r.hasSavedRecord ? r.remainingLoan : r.prevRemainingLoan;
      const totalTab = r.hasSavedRecord ? r.totalSavings : r.prevTotalSavings;
      const cat = r.hasSavedRecord ? r.notes : "";

      lines.push(
        [
          escapeCsvCell(r.nik),
          escapeCsvCell(r.name),
          escapeCsvCell(r.accountNo),
          escapeCsvCell(r.bank),
          gaji > 0 ? gaji : "",
          potUtang > 0 ? potUtang : "",
          potTab > 0 ? potTab : "",
          sisa > 0 ? sisa : "",
          totalTab > 0 ? totalTab : "",
          escapeCsvCell(cat),
        ].join(",")
      );
    }

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `template_payroll_${year}-${String(month).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export full 19-column recap CSV matching company Excel layout
  const handleExportRecapCsv = () => {
    const headers = [
      "NIK",
      "Nama",
      "Rekening",
      "Bank",
      "Gaji Terakhir",
      "Absen (Rp)",
      "Lembur (Rp)",
      "Bruto",
      "Pot Utang",
      "Pot Tab",
      "Gaji Bersih",
      "Masuk",
      "Sakit",
      "Lembur (Hr)",
      "Absen/Izin",
      "Kurang/Telat",
      "Sisa Tunggakan",
      "Tab",
      "Cat",
    ];

    const lines = [headers.join(",")];
    for (const r of filteredRows) {
      lines.push(
        [
          escapeCsvCell(r.nik),
          escapeCsvCell(r.name),
          escapeCsvCell(r.accountNo),
          escapeCsvCell(r.bank),
          r.baseSalary || 0,
          r.deductionAbsent || 0,
          r.overtimePay || 0,
          r.grossTotal || 0,
          r.deductionLoan || 0,
          r.deductionSavings || 0,
          r.netTotal || 0,
          r.isAttendanceExempt ? "-" : r.presentDays,
          r.isAttendanceExempt ? "-" : r.sickDays,
          r.isAttendanceExempt ? "-" : r.overtimeDays,
          r.isAttendanceExempt ? "-" : r.absentDays,
          r.isAttendanceExempt ? "-" : r.lateDays,
          r.remainingLoan || 0,
          r.totalSavings || 0,
          escapeCsvCell(r.notes),
        ].join(",")
      );
    }

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap_payroll_${year}-${String(month).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Handle CSV file upload -> apply directly to table and persist silently in background
  const handleCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = parsePayrollCsv(text);
      if (parsed.length === 0) {
        setFeedback({
          type: "error",
          text: "File CSV kosong atau header tidak dikenali. Gunakan tombol Download Template CSV agar format kolom sesuai.",
        });
        return;
      }

      const byNik = new Map<string, BulkPayrollRow>();
      const byName = new Map<string, BulkPayrollRow>();
      for (const r of data.rows) {
        byNik.set(r.nik.trim().toLowerCase(), r);
        byNik.set(r.pin.trim().toLowerCase(), r);
        byName.set(r.name.trim().toLowerCase(), r);
      }

      const matchedByEmpId = new Map<
        string,
        {
          bank: string;
          rekening: string;
          baseSalary: number;
          deductionLoan: number;
          deductionSavings: number;
          remainingLoan: number;
          totalSavings: number;
          notes: string;
        }
      >();

      for (const row of parsed) {
        const matched =
          (row.nik ? byNik.get(row.nik.toLowerCase()) : undefined) ||
          (row.name ? byName.get(row.name.toLowerCase()) : undefined) ||
          null;
        if (matched) {
          matchedByEmpId.set(matched.employeeId, {
            bank: row.bank,
            rekening: row.rekening,
            baseSalary: row.baseSalary,
            deductionLoan: row.deductionLoan,
            deductionSavings: row.deductionSavings,
            remainingLoan: row.remainingLoan,
            totalSavings: row.totalSavings,
            notes: row.notes,
          });
        }
      }

      if (matchedByEmpId.size === 0) {
        setFeedback({
          type: "error",
          text: "Tidak ada NIK atau nama pada CSV yang cocok dengan daftar karyawan aktif.",
        });
        return;
      }

      // Immediately update UI table with computed values
      const nextRows: BulkPayrollRow[] = data.rows.map((r) => {
        const incoming = matchedByEmpId.get(r.employeeId);
        if (!incoming) return r;

        const effectiveBank = r.bank || incoming.bank;
        const effectiveAccountNo = r.accountNo || incoming.rekening;
        const effectiveBankAccount =
          r.bankAccount?.trim() ||
          [effectiveBank, effectiveAccountNo].filter(Boolean).join(" ") ||
          null;

        const calc = computePayrollAmounts({
          baseSalary: incoming.baseSalary,
          workingDays: r.workingDays,
          overtimeDays: r.overtimeDays,
          absentDays: r.absentDays,
          deductionLoan: incoming.deductionLoan,
          deductionSavings: incoming.deductionSavings,
          isAttendanceExempt: r.isAttendanceExempt,
        });

        const waText = buildWhatsAppSlipText({
          year,
          month,
          employeeNo: r.nik,
          employeeName: r.name,
          bankAccount: effectiveBankAccount,
          isAttendanceExempt: r.isAttendanceExempt,
          baseSalary: incoming.baseSalary,
          overtimePay: calc.overtimePay,
          deductionAbsent: calc.deductionAbsent,
          deductionLoan: incoming.deductionLoan,
          deductionSavings: incoming.deductionSavings,
          remainingLoan: incoming.remainingLoan,
          totalSavings: incoming.totalSavings,
          netTotal: calc.netTotal,
          presentDays: r.presentDays,
          sickDays: r.sickDays,
          overtimeDays: r.overtimeDays,
          absentDays: r.absentDays,
          lateDays: r.lateDays,
          notes: incoming.notes,
        });

        return {
          ...r,
          bank: effectiveBank,
          accountNo: effectiveAccountNo,
          bankAccount: effectiveBankAccount,
          hasSavedRecord: true,
          baseSalary: incoming.baseSalary,
          dailyRate: calc.dailyRate,
          deductionAbsent: calc.deductionAbsent,
          overtimePay: calc.overtimePay,
          grossTotal: calc.grossTotal,
          deductionLoan: incoming.deductionLoan,
          deductionSavings: incoming.deductionSavings,
          deductionTotal: calc.deductionTotal,
          netTotal: calc.netTotal,
          remainingLoan: incoming.remainingLoan,
          totalSavings: incoming.totalSavings,
          notes: incoming.notes,
          whatsappSlipText: waText,
        };
      });

      setData((prev) => ({ ...prev, rows: nextRows }));

      // Silent background save to database without UI notification
      void bulkSavePayrollRecords({
        year,
        month,
        items: Array.from(matchedByEmpId.entries()).map(([employeeId, v]) => ({
          employeeId,
          baseSalary: v.baseSalary,
          deductionLoan: v.deductionLoan,
          deductionSavings: v.deductionSavings,
          remainingLoan: v.remainingLoan,
          totalSavings: v.totalSavings,
          notes: v.notes,
        })),
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal membaca file CSV.",
      });
    }
  };

  const handleClearScreen = () => {
    setCopiedIds({});
    setJustCopiedId(null);
    setFeedback(null);
    setData((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => ({
        ...r,
        hasSavedRecord: false,
        baseSalary: 0,
        dailyRate: 0,
        deductionAbsent: 0,
        overtimePay: 0,
        grossTotal: 0,
        deductionLoan: 0,
        deductionSavings: 0,
        deductionTotal: 0,
        netTotal: 0,
        remainingLoan: 0,
        totalSavings: 0,
        notes: "",
        whatsappSlipText: buildWhatsAppSlipText({
          year,
          month,
          employeeNo: r.nik,
          employeeName: r.name,
          bankAccount: r.bankAccount,
          isAttendanceExempt: r.isAttendanceExempt,
          baseSalary: 0,
          overtimePay: 0,
          deductionAbsent: 0,
          deductionLoan: 0,
          deductionSavings: 0,
          remainingLoan: 0,
          totalSavings: 0,
          netTotal: 0,
          presentDays: r.presentDays,
          sickDays: r.sickDays,
          overtimeDays: r.overtimeDays,
          absentDays: r.absentDays,
          lateDays: r.lateDays,
          notes: "",
        }),
      })),
    }));
  };

  const handleCopyWa = async (row: BulkPayrollRow) => {
    const text = row.whatsappSlipText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopiedIds((prev) => ({ ...prev, [row.employeeId]: true }));
    setJustCopiedId(row.employeeId);
    setTimeout(() => {
      setJustCopiedId((curr) => (curr === row.employeeId ? null : curr));
    }, 2000);

    // Silent background save to database without UI notification
    void bulkSavePayrollRecords({
      year,
      month,
      items: [
        {
          employeeId: row.employeeId,
          baseSalary: row.baseSalary,
          deductionLoan: row.deductionLoan,
          deductionSavings: row.deductionSavings,
          remainingLoan: row.remainingLoan,
          totalSavings: row.totalSavings,
          notes: row.notes,
          overridePresentDays: row.presentDays,
          overrideSickDays: row.sickDays,
          overrideOvertimeDays: row.overtimeDays,
          overrideAbsentDays: row.absentDays,
          overrideLateDays: row.lateDays,
          overrideOvertimePay: row.overtimePay,
          overrideDeductionAbsent: row.deductionAbsent,
        },
      ],
    });
  };

  const openEditModal = (row: BulkPayrollRow) => {
    setEditRow(row);
    setEditBaseSalary(row.baseSalary);
    setEditPotUtang(row.deductionLoan);
    setEditPotTab(row.deductionSavings);
    setEditSisaTunggakan(row.remainingLoan);
    setEditTotalTab(row.totalSavings);
    setEditNotes(row.notes);
    setEditPresentDays(row.presentDays);
    setEditSickDays(row.sickDays);
    setEditOvertimeDays(row.overtimeDays);
    setEditAbsentDays(row.absentDays);
    setEditLateDays(row.lateDays);
    setEditOverrideEnabled(false);
    setEditOvertimePay(row.overtimePay);
    setEditPotAbsen(row.deductionAbsent);
  };

  const editPreviewCalc = useMemo(() => {
    if (!editRow) return null;
    const amounts = computePayrollAmounts({
      baseSalary: editBaseSalary,
      workingDays: editRow.workingDays,
      overtimeDays: editOvertimeDays,
      absentDays: editAbsentDays,
      deductionLoan: editPotUtang,
      deductionSavings: editPotTab,
      isAttendanceExempt: editRow.isAttendanceExempt,
      overrideOvertimePay: editOverrideEnabled ? editOvertimePay : undefined,
      overrideDeductionAbsent: editOverrideEnabled ? editPotAbsen : undefined,
    });
    const waText = buildWhatsAppSlipText({
      year,
      month,
      employeeNo: editRow.nik,
      employeeName: editRow.name,
      bankAccount: editRow.bankAccount,
      isAttendanceExempt: editRow.isAttendanceExempt,
      baseSalary: editBaseSalary,
      overtimePay: amounts.overtimePay,
      deductionAbsent: amounts.deductionAbsent,
      deductionLoan: editPotUtang,
      deductionSavings: editPotTab,
      remainingLoan: editSisaTunggakan,
      totalSavings: editTotalTab,
      netTotal: amounts.netTotal,
      presentDays: editPresentDays,
      sickDays: editSickDays,
      overtimeDays: editOvertimeDays,
      absentDays: editAbsentDays,
      lateDays: editLateDays,
      notes: editNotes,
    });
    return { amounts, waText };
  }, [
    editRow,
    editBaseSalary,
    editPotUtang,
    editPotTab,
    editSisaTunggakan,
    editTotalTab,
    editNotes,
    editPresentDays,
    editSickDays,
    editOvertimeDays,
    editAbsentDays,
    editLateDays,
    editOverrideEnabled,
    editOvertimePay,
    editPotAbsen,
    year,
    month,
  ]);

  const handleSaveSingleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow || !editPreviewCalc) return;
    setEditSaving(true);
    setFeedback(null);
    try {
      const targetRow = editRow;
      const calc = editPreviewCalc.amounts;
      const waText = editPreviewCalc.waText;

      // Immediately update table state
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((r) =>
          r.employeeId !== targetRow.employeeId
            ? r
            : {
                ...r,
                hasSavedRecord: true,
                baseSalary: editBaseSalary,
                dailyRate: calc.dailyRate,
                deductionAbsent: calc.deductionAbsent,
                overtimePay: calc.overtimePay,
                grossTotal: calc.grossTotal,
                deductionLoan: editPotUtang,
                deductionSavings: editPotTab,
                deductionTotal: calc.deductionTotal,
                netTotal: calc.netTotal,
                remainingLoan: editSisaTunggakan,
                totalSavings: editTotalTab,
                presentDays: editPresentDays,
                sickDays: editSickDays,
                overtimeDays: editOvertimeDays,
                absentDays: editAbsentDays,
                lateDays: editLateDays,
                notes: editNotes,
                whatsappSlipText: waText,
              }
        ),
      }));
      setEditRow(null);

      // Persist silently in background
      void bulkSavePayrollRecords({
        year,
        month,
        items: [
          {
            employeeId: targetRow.employeeId,
            baseSalary: editBaseSalary,
            deductionLoan: editPotUtang,
            deductionSavings: editPotTab,
            remainingLoan: editSisaTunggakan,
            totalSavings: editTotalTab,
            notes: editNotes,
            overridePresentDays: editPresentDays,
            overrideSickDays: editSickDays,
            overrideOvertimeDays: editOvertimeDays,
            overrideAbsentDays: editAbsentDays,
            overrideLateDays: editLateDays,
            overrideOvertimePay: editOverrideEnabled ? editOvertimePay : undefined,
            overrideDeductionAbsent: editOverrideEnabled ? editPotAbsen : undefined,
          },
        ],
      });
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header & Bulk Actions Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            Payroll &amp; Slip Gaji
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Periode <strong className="text-[var(--foreground)]">{periodLabel}</strong> ({data.workingDaysInMonth} hari kerja). Import CSV untuk hitung otomatis absensi, lembur, potongan harian, dan slip WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Selector */}
          <select
            aria-label="Pilih bulan payroll"
            value={month}
            onChange={(e) => handlePeriodChange(year, parseInt(e.target.value, 10))}
            disabled={isPending}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
          >
            {FULL_MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Pilih tahun payroll"
            value={year}
            onChange={(e) => handlePeriodChange(parseInt(e.target.value, 10), month)}
            disabled={isPending}
            className="min-h-[40px] px-3 py-1.5 text-xs font-mono font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadTemplateCsv}
            disabled={isPending || data.rows.length === 0}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors disabled:opacity-50"
          >
            Download Template CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isPending || data.rows.length === 0}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            Import CSV Bulk
          </button>

          <button
            type="button"
            onClick={handleExportRecapCsv}
            disabled={isPending || filteredRows.length === 0}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors disabled:opacity-50"
          >
            Ekspor Rekap CSV
          </button>

          {totals.baseSalary > 0 && (
            <button
              type="button"
              onClick={handleClearScreen}
              title="Kosongkan seluruh nominal gaji di layar (arsip database tetap aman)"
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-md border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
            >
              Bersihkan Layar
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {(feedback || data.error) && (
        <div
          role="alert"
          className={`p-3 rounded-md border text-xs font-medium flex items-center justify-between gap-2 ${
            (feedback?.type === "error" || data.error)
              ? "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200"
              : "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-900 dark:text-emerald-200"
          }`}
        >
          <span>{feedback?.text || data.error}</span>
          {feedback && (
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-current opacity-70 hover:opacity-100 px-1"
              aria-label="Tutup notifikasi"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
          <div className="text-[11px] font-medium text-[var(--muted)]">Total Pegawai</div>
          <div className="text-lg font-bold text-[var(--foreground)] mt-0.5 font-mono">
            {filteredRows.length} Pegawai
          </div>
        </div>
        <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
          <div className="text-[11px] font-medium text-[var(--muted)]">Total Bruto</div>
          <div className="text-lg font-bold text-[var(--foreground)] mt-0.5 font-mono">
            {formatRp(totals.grossTotal)}
          </div>
        </div>
        <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)]">
          <div className="text-[11px] font-medium text-[var(--muted)]">Total Potongan</div>
          <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5 font-mono">
            {formatRp(totals.deductionTotal)}
          </div>
        </div>
        <div className="p-3.5 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30">
          <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
            Total Transfer (Gaji Bersih)
          </div>
          <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 font-mono">
            {formatRp(totals.netTotal)}
          </div>
        </div>
      </div>

      {/* Search & Info Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, NIK, atau departemen..."
          className="w-full sm:w-72 min-h-[38px] px-3 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
        />
        <div className="text-[11px] text-[var(--muted)]">
          Aturan aktif: <strong>Izin = Absen</strong>, Lembur otomatis = <code className="font-mono">max(0, Hadir - {data.workingDaysInMonth})</code>, Founder bebas absen tampil <code className="font-mono">-</code>.
        </div>
      </div>

      {/* Excel-Style Main Payroll Table */}
      <div className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden">
        {isPending ? (
          <div className="py-16 text-center text-xs text-[var(--muted)]">
            Memuat rekap payroll {periodLabel}...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-16 text-center text-xs text-[var(--muted)]">
            Tidak ada data karyawan aktif yang cocok.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px] whitespace-nowrap">
              <thead>
                <tr className="border-b border-[var(--border)] bg-slate-100/80 dark:bg-slate-900/70 text-[var(--foreground)] font-semibold">
                  <th scope="col" className="px-2.5 py-2.5 font-mono">NIK</th>
                  <th scope="col" className="px-2.5 py-2.5 sticky left-0 z-10 bg-slate-100 dark:bg-slate-900 border-r border-[var(--border)]">
                    Nama
                  </th>
                  <th scope="col" className="px-2.5 py-2.5 font-mono">Rekening</th>
                  <th scope="col" className="px-2.5 py-2.5">Bank</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Gaji Terakhir</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Absen</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Lembur</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Bruto</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Pot Utang</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Pot Tab</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right text-emerald-700 dark:text-emerald-400">
                    Gaji Bersih
                  </th>
                  <th scope="col" className="px-2 py-2.5 text-center border-l border-[var(--border)]">Masuk</th>
                  <th scope="col" className="px-2 py-2.5 text-center">Sakit</th>
                  <th scope="col" className="px-2 py-2.5 text-center">Lembur</th>
                  <th scope="col" className="px-2 py-2.5 text-center">Absen</th>
                  <th scope="col" className="px-2 py-2.5 text-center">Telat</th>
                  <th scope="col" className="px-2.5 py-2.5 text-right border-l border-[var(--border)]">
                    Sisa Tunggakan
                  </th>
                  <th scope="col" className="px-2.5 py-2.5 text-right">Tab</th>
                  <th scope="col" className="px-2.5 py-2.5">Cat</th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-center sticky right-0 z-10 bg-slate-100 dark:bg-slate-900 border-l border-[var(--border)]"
                  >
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredRows.map((row) => {
                  const isCopied = Boolean(copiedIds[row.employeeId]);
                  const isJustCopied = justCopiedId === row.employeeId;
                  return (
                    <tr
                      key={row.employeeId}
                      className="hover:bg-[var(--border)]/25 transition-colors"
                    >
                      <td className="px-2.5 py-2 font-mono text-[var(--muted)]">{row.nik}</td>
                      <td className="px-2.5 py-2 sticky left-0 z-10 bg-[var(--card-bg)] border-r border-[var(--border)] font-medium text-[var(--foreground)]">
                        <div className="flex items-center gap-1.5">
                          <span>{row.name}</span>
                          {row.isAttendanceExempt && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                              Bebas Absen
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 font-mono text-[var(--muted)]">
                        {row.accountNo || "-"}
                      </td>
                      <td className="px-2.5 py-2 text-[var(--muted)]">{row.bank || "-"}</td>
                      <td className="px-2.5 py-2 text-right font-mono text-[var(--foreground)]">
                        {formatNum(row.baseSalary)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-rose-600 dark:text-rose-400">
                        {formatNum(row.deductionAbsent)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                        {formatNum(row.overtimePay)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold text-[var(--foreground)]">
                        {formatNum(row.grossTotal)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-rose-600 dark:text-rose-400">
                        {formatNum(row.deductionLoan)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-rose-600 dark:text-rose-400">
                        {formatNum(row.deductionSavings)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {formatNum(row.netTotal)}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-l border-[var(--border)] text-[var(--foreground)]">
                        {row.isAttendanceExempt || row.presentDays <= 0 ? "-" : row.presentDays}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-purple-700 dark:text-purple-300">
                        {row.isAttendanceExempt || row.sickDays <= 0 ? "-" : row.sickDays}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-emerald-700 dark:text-emerald-300">
                        {row.isAttendanceExempt || row.overtimeDays <= 0 ? "-" : row.overtimeDays}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-rose-600 dark:text-rose-400">
                        {row.isAttendanceExempt || row.absentDays <= 0 ? "-" : row.absentDays}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-amber-700 dark:text-amber-300">
                        {row.isAttendanceExempt || row.lateDays <= 0 ? "-" : row.lateDays}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono border-l border-[var(--border)] text-[var(--muted)]">
                        {formatNum(row.remainingLoan)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-[var(--muted)]">
                        {formatNum(row.totalSavings)}
                      </td>
                      <td className="px-2.5 py-2 max-w-[160px] truncate text-[var(--muted)]" title={row.notes}>
                        {row.notes || "-"}
                      </td>
                      <td className="px-2.5 py-1.5 sticky right-0 z-10 bg-[var(--card-bg)] border-l border-[var(--border)]">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyWa(row)}
                            disabled={!row.hasSavedRecord && row.baseSalary <= 0}
                            title={
                              row.hasSavedRecord || row.baseSalary > 0
                                ? "Salin teks slip gaji WhatsApp"
                                : "Isi gaji atau import CSV terlebih dahulu"
                            }
                            className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
                              isJustCopied
                                ? "bg-emerald-600 text-white"
                                : isCopied
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                                : "bg-[var(--brand)] text-white hover:opacity-90"
                            }`}
                          >
                            {isJustCopied ? "Tersalin!" : isCopied ? "✓ Salin WA" : "Salin WA"}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="min-h-[30px] px-2 py-1 rounded text-[11px] font-semibold border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--border)] bg-slate-100/90 dark:bg-slate-900/90 font-bold text-[var(--foreground)]">
                  <td colSpan={4} className="px-2.5 py-2.5">
                    TOTAL ({filteredRows.length} Pegawai)
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono">{formatNum(totals.baseSalary)}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                    {formatNum(totals.deductionAbsent)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {formatNum(totals.overtimePay)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono">{formatNum(totals.grossTotal)}</td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                    {formatNum(totals.deductionLoan)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-rose-600 dark:text-rose-400">
                    {formatNum(totals.deductionSavings)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-300">
                    {formatNum(totals.netTotal)}
                  </td>
                  <td colSpan={9} className="px-2.5 py-2.5" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Single-Row Quick Edit Modal */}
      {editRow && editPreviewCalc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-payroll-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-3xl p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs my-8">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <h2 id="edit-payroll-title" className="text-base font-bold text-[var(--foreground)]">
                  Edit Slip Gaji: {editRow.name}
                </h2>
                <p className="text-[var(--muted)] mt-0.5">
                  NIK <span className="font-mono">{editRow.nik}</span> | Periode {periodLabel}
                  {editRow.isAttendanceExempt ? " | Bebas Absensi" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                disabled={editSaving}
                aria-label="Tutup dialog"
                className="min-w-[36px] min-h-[36px] rounded text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSingleEdit} className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-[var(--foreground)] mb-1">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editBaseSalary ? new Intl.NumberFormat("id-ID").format(editBaseSalary) : ""}
                    onChange={(e) => setEditBaseSalary(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                  {!editRow.isAttendanceExempt && editPreviewCalc.amounts.dailyRate > 0 && (
                    <p className="text-[11px] text-[var(--muted)] mt-1">
                      Gaji harian: <strong className="font-mono">{formatRp(editPreviewCalc.amounts.dailyRate)}</strong> ({editRow.workingDays} hari kerja)
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-[var(--foreground)] mb-1">
                      Pot. Utang (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editPotUtang ? new Intl.NumberFormat("id-ID").format(editPotUtang) : ""}
                      onChange={(e) => setEditPotUtang(parseDigits(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--foreground)] mb-1">
                      Pot. Tabungan (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editPotTab ? new Intl.NumberFormat("id-ID").format(editPotTab) : ""}
                      onChange={(e) => setEditPotTab(parseDigits(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-[var(--foreground)] mb-1">
                      Sisa Tunggakan (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editSisaTunggakan ? new Intl.NumberFormat("id-ID").format(editSisaTunggakan) : ""}
                      onChange={(e) => setEditSisaTunggakan(parseDigits(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--foreground)] mb-1">
                      Total Tabungan (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editTotalTab ? new Intl.NumberFormat("id-ID").format(editTotalTab) : ""}
                      onChange={(e) => setEditTotalTab(parseDigits(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                </div>

                {!editRow.isAttendanceExempt && (
                  <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--background)] space-y-2.5">
                    <div className="font-semibold text-[var(--foreground)]">
                      Ringkasan Kehadiran (Hari)
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-[var(--muted)] mb-0.5">Masuk</label>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={editPresentDays}
                          onChange={(e) => setEditPresentDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full min-h-[34px] px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--muted)] mb-0.5">Sakit</label>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={editSickDays}
                          onChange={(e) => setEditSickDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full min-h-[34px] px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--muted)] mb-0.5">Lembur</label>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={editOvertimeDays}
                          onChange={(e) => setEditOvertimeDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full min-h-[34px] px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--muted)] mb-0.5">Absen/Izin</label>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={editAbsentDays}
                          onChange={(e) => setEditAbsentDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full min-h-[34px] px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono text-center"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--muted)] mb-0.5">Telat</label>
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={editLateDays}
                          onChange={(e) => setEditLateDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full min-h-[34px] px-2 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono text-center"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--foreground)] pt-1 border-t border-[var(--border)]">
                      <input
                        type="checkbox"
                        checked={editOverrideEnabled}
                        onChange={(e) => {
                          setEditOverrideEnabled(e.target.checked);
                          if (e.target.checked) {
                            setEditOvertimePay(editPreviewCalc.amounts.overtimePay);
                            setEditPotAbsen(editPreviewCalc.amounts.deductionAbsent);
                          }
                        }}
                        className="w-4 h-4 accent-[var(--brand)]"
                      />
                      <span>Override Manual Nominal Lembur / Pot. Absen</span>
                    </label>
                    {editOverrideEnabled && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div>
                          <label className="block text-[11px] text-[var(--muted)] mb-1">
                            Lembur (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={editOvertimePay ? new Intl.NumberFormat("id-ID").format(editOvertimePay) : ""}
                            onChange={(e) => setEditOvertimePay(parseDigits(e.target.value))}
                            className="w-full min-h-[34px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[var(--muted)] mb-1">
                            Pot. Absen (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={editPotAbsen ? new Intl.NumberFormat("id-ID").format(editPotAbsen) : ""}
                            onChange={(e) => setEditPotAbsen(parseDigits(e.target.value))}
                            className="w-full min-h-[34px] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[var(--foreground)] mb-1">
                    Catatan
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Opsional..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>

              {/* Live WhatsApp Preview */}
              <div className="flex flex-col">
                <div className="text-[11px] font-semibold text-[var(--muted)] mb-1">
                  Preview Teks Slip WhatsApp
                </div>
                <pre className="flex-1 p-3 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-[11px] leading-relaxed whitespace-pre-wrap overflow-auto max-h-[340px]">
                  {editPreviewCalc.waText}
                </pre>
              </div>

              <div className="md:col-span-2 flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setEditRow(null)}
                  disabled={editSaving}
                  className="min-h-[40px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="min-h-[40px] px-5 py-2 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {editSaving ? "Menerapkan..." : "Terapkan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function BulkPayrollSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true">
      <div className="h-14 bg-[var(--border)] rounded-md" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 bg-[var(--border)] rounded-md" />
        ))}
      </div>
      <div className="h-96 bg-[var(--border)] rounded-md" />
    </div>
  );
}
