"use client";

// Interactive Payroll & Payslip View
// Allows selecting employee, period, auto-computing attendance summary,
// flexible salary & deduction inputs, instant Take-Home-Pay, PDF download, and email dispatch.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PayrollDataResult,
  getPayrollData,
  savePayrollRecord,
  sendPayslipEmail,
} from "./actions";
import { jsPDF } from "jspdf";

interface PayrollViewProps {
  initialData: PayrollDataResult;
}

export function PayrollView({ initialData }: PayrollViewProps) {
  const router = useRouter();
  const [data, setData] = useState<PayrollDataResult>(initialData);
  const [isPending, startTransition] = useTransition();

  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    initialData.selectedEmployee?.id || initialData.employees[0]?.id || ""
  );
  const [year, setYear] = useState<number>(initialData.year);
  const [month, setMonth] = useState<number>(initialData.month);

  // Earnings Form Inputs
  const [baseSalary, setBaseSalary] = useState<number>(
    initialData.savedRecord?.baseSalary || 0
  );
  const [allowance, setAllowance] = useState<number>(
    initialData.savedRecord?.allowance || 0
  );
  const [overtimePay, setOvertimePay] = useState<number>(
    initialData.savedRecord?.overtimePay || 0
  );
  const [bonus, setBonus] = useState<number>(
    initialData.savedRecord?.bonus || 0
  );
  const [otherEarnings, setOtherEarnings] = useState<number>(
    initialData.savedRecord?.otherEarnings || 0
  );

  // Deductions Form Inputs
  const [deductionAbsent, setDeductionAbsent] = useState<number>(
    initialData.savedRecord?.deductionAbsent || 0
  );
  const [deductionLate, setDeductionLate] = useState<number>(
    initialData.savedRecord?.deductionLate || 0
  );
  const [deductionBpjs, setDeductionBpjs] = useState<number>(
    initialData.savedRecord?.deductionBpjs || 0
  );
  const [deductionLoan, setDeductionLoan] = useState<number>(
    initialData.savedRecord?.deductionLoan || 0
  );
  const [otherDeductions, setOtherDeductions] = useState<number>(
    initialData.savedRecord?.otherDeductions || 0
  );

  const [notes, setNotes] = useState<string>(initialData.savedRecord?.notes || "");

  // Feedback State
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [saveLoading, setSaveLoading] = useState(false);

  // Email Modal State
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailTarget, setEmailTarget] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  // Calculations
  const grossTotal = baseSalary + allowance + overtimePay + bonus + otherEarnings;
  const deductionTotal =
    deductionAbsent + deductionLate + deductionBpjs + deductionLoan + otherDeductions;
  const netTotal = Math.max(0, grossTotal - deductionTotal);

  const monthNames = [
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
  const periodLabel = `${monthNames[month - 1]} ${year}`;

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const handlePeriodOrEmpChange = (newEmpId: string, newYear: number, newMonth: number) => {
    setSelectedEmpId(newEmpId);
    setYear(newYear);
    setMonth(newMonth);
    setFeedback(null);

    const mQuery = `${newYear}-${String(newMonth).padStart(2, "0")}`;
    router.push(`/payroll?employeeId=${newEmpId}&year=${newYear}&month=${newMonth}`);

    startTransition(async () => {
      const refreshed = await getPayrollData({
        employeeId: newEmpId,
        year: newYear,
        month: newMonth,
      });
      setData(refreshed);

      if (refreshed.savedRecord) {
        setBaseSalary(refreshed.savedRecord.baseSalary);
        setAllowance(refreshed.savedRecord.allowance);
        setOvertimePay(refreshed.savedRecord.overtimePay);
        setBonus(refreshed.savedRecord.bonus);
        setOtherEarnings(refreshed.savedRecord.otherEarnings);

        setDeductionAbsent(refreshed.savedRecord.deductionAbsent);
        setDeductionLate(refreshed.savedRecord.deductionLate);
        setDeductionBpjs(refreshed.savedRecord.deductionBpjs);
        setDeductionLoan(refreshed.savedRecord.deductionLoan);
        setOtherDeductions(refreshed.savedRecord.otherDeductions);
        setNotes(refreshed.savedRecord.notes || "");
      } else {
        // Reset or suggest deductions based on attendance
        setBaseSalary(0);
        setAllowance(0);
        setOvertimePay(0);
        setBonus(0);
        setOtherEarnings(0);
        setDeductionAbsent(0);
        setDeductionLate(0);
        setDeductionBpjs(0);
        setDeductionLoan(0);
        setOtherDeductions(0);
        setNotes("");
      }
    });
  };

  const handleSavePayroll = async () => {
    if (!data.selectedEmployee) return;
    setSaveLoading(true);
    setFeedback(null);

    try {
      const res = await savePayrollRecord({
        employeeId: data.selectedEmployee.id,
        periodYear: year,
        periodMonth: month,
        workingDays: data.attendanceSummary.workingDays,
        presentDays: data.attendanceSummary.presentDays,
        sickDays: data.attendanceSummary.sickDays,
        permissionDays: data.attendanceSummary.permissionDays,
        absentDays: data.attendanceSummary.absentDays,
        lateMinutes: data.attendanceSummary.totalLateMin,
        overtimeHours: 0,
        baseSalary,
        allowance,
        overtimePay,
        bonus,
        otherEarnings,
        deductionLate,
        deductionAbsent,
        deductionBpjs,
        deductionLoan,
        otherDeductions,
        grossTotal,
        deductionTotal,
        netTotal,
        notes: notes.trim() || undefined,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          text: `Data payroll untuk ${data.selectedEmployee.name} periode ${periodLabel} berhasil disimpan.`,
        });
        const refreshed = await getPayrollData({
          employeeId: selectedEmpId,
          year,
          month,
        });
        setData(refreshed);
      } else {
        setFeedback({
          type: "error",
          text: res.error || "Gagal menyimpan data payroll.",
        });
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Terjadi kesalahan." });
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!data.selectedEmployee) return;

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const emp = data.selectedEmployee;
    const att = data.attendanceSummary;

    // Header Background Accent
    doc.setFillColor(15, 23, 42); // Navy 900
    doc.rect(0, 0, 210, 32, "F");

    // Company Name & Brand
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("JAMES BOOGIE INDONESIA", 14, 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Human Resource Information System - Official Slip Gaji", 14, 19);
    doc.text(`Periode Penggajian: ${periodLabel}`, 14, 25);

    // Title Badge
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("SLIP GAJI", 160, 16);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("DOKUMEN RESMI", 160, 22);

    // Employee Profile Block
    let y = 42;
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("INFORMASI KARYAWAN", 14, y);

    y += 4;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y, 196, y);

    y += 7;
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Nama Karyawan", 14, y);
    doc.text(":", 50, y);
    doc.setFont("helvetica", "bold");
    doc.text(emp.name, 53, y);

    doc.setFont("helvetica", "normal");
    doc.text("Departemen", 115, y);
    doc.text(":", 145, y);
    doc.text(emp.departmentName, 148, y);

    y += 6;
    doc.text("Nomor Induk / PIN", 14, y);
    doc.text(":", 50, y);
    doc.text(emp.employeeNo || emp.pin, 53, y);

    doc.text("Jabatan / Posisi", 115, y);
    doc.text(":", 145, y);
    doc.text(emp.jobTitle || "-", 148, y);

    // Attendance Summary Box
    y += 10;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, y, 182, 18, 2, 2, "F");
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, y, 182, 18, 2, 2, "S");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text("REKAP KEHADIRAN BULAN INI", 18, y + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(
      `Hari Kerja: ${att.workingDays}  |  Hadir: ${att.presentDays}  |  Sakit: ${att.sickDays}  |  Izin: ${att.permissionDays}  |  Mangkir/Absen: ${att.absentDays}  |  Terlambat: ${att.totalLateMin} Menit`,
      18,
      y + 12
    );

    // Earnings & Deductions Tables
    y += 26;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);

    // Left Column: Pendapatan
    doc.text("PENDAPATAN (PENERIMAAN)", 14, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 2, 100, y + 2);

    // Right Column: Potongan
    doc.text("POTONGAN", 110, y);
    doc.line(110, y + 2, 196, y + 2);

    const earningsItems = [
      { label: "Gaji Pokok", val: baseSalary },
      { label: "Tunjangan Jabatan / Makan", val: allowance },
      { label: "Uang Lembur", val: overtimePay },
      { label: "Bonus / Insentif", val: bonus },
      { label: "Tambahan Lainnya", val: otherEarnings },
    ];

    const deductionItems = [
      { label: "Potongan Mangkir / Absen", val: deductionAbsent },
      { label: "Potongan Keterlambatan", val: deductionLate },
      { label: "BPJS Kesehatan / TK", val: deductionBpjs },
      { label: "Kasbon / Pinjaman", val: deductionLoan },
      { label: "Potongan Lainnya", val: otherDeductions },
    ];

    let rowY = y + 8;
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");

    for (let i = 0; i < 5; i++) {
      // Earning item
      doc.text(earningsItems[i].label, 14, rowY);
      doc.text(formatRupiah(earningsItems[i].val), 100, rowY, { align: "right" });

      // Deduction item
      doc.text(deductionItems[i].label, 110, rowY);
      doc.text(formatRupiah(deductionItems[i].val), 196, rowY, { align: "right" });

      rowY += 6;
    }

    // Subtotals
    rowY += 2;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, rowY, 100, rowY);
    doc.line(110, rowY, 196, rowY);

    rowY += 6;
    doc.setFont("helvetica", "bold");
    doc.text("Total Pendapatan Kotor", 14, rowY);
    doc.text(formatRupiah(grossTotal), 100, rowY, { align: "right" });

    doc.text("Total Potongan", 110, rowY);
    doc.text(formatRupiah(deductionTotal), 196, rowY, { align: "right" });

    // Net Total (Take Home Pay) Box
    rowY += 12;
    doc.setFillColor(240, 253, 244); // Emerald 50
    doc.roundedRect(14, rowY, 182, 20, 2, 2, "F");
    doc.setDrawColor(187, 247, 208); // Emerald 200
    doc.roundedRect(14, rowY, 182, 20, 2, 2, "S");

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 101, 52); // Emerald 800
    doc.text("GAJI BERSIH DITERIMA (TAKE HOME PAY)", 20, rowY + 9);
    doc.setFontSize(14);
    doc.text(formatRupiah(netTotal), 190, rowY + 13, { align: "right" });

    // Notes
    if (notes.trim()) {
      rowY += 26;
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(`Catatan: ${notes.trim()}`, 14, rowY);
    }

    // Signature Area
    const signY = 220;
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(71, 85, 105);

    doc.text("Diterima Oleh Karyawan,", 30, signY);
    doc.line(20, signY + 25, 75, signY + 25);
    doc.setFont("helvetica", "bold");
    doc.text(emp.name, 47, signY + 30, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.text("Disahkan Oleh HRD / Manajemen,", 135, signY);
    doc.line(130, signY + 25, 185, signY + 25);
    doc.setFont("helvetica", "bold");
    doc.text("JAMES BOOGIE MANAGEMENT", 158, signY + 30, { align: "center" });

    // Footer note
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(148, 163, 184);
    doc.text(
      "Dokumen ini digenerate otomatis oleh Sistem HRIS James Boogie dan sah tanpa tanda tangan basah jika bertanda digital.",
      105,
      275,
      { align: "center" }
    );

    const safeFilename = `Slip_Gaji_${emp.name.replace(/\s+/g, "_")}_${month}_${year}.pdf`;
    doc.save(safeFilename);
  };

  const handleSendEmail = async () => {
    if (!data.selectedEmployee || !emailTarget.trim()) return;
    setEmailLoading(true);
    try {
      const emp = data.selectedEmployee;
      const att = data.attendanceSummary;

      const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0f172a; margin-top: 0;">JAMES BOOGIE INDONESIA</h2>
          <p style="color: #64748b; font-size: 13px;">Slip Gaji Resmi - Periode ${periodLabel}</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
          <table style="width: 100%; font-size: 13px; margin-bottom: 15px;">
            <tr><td><strong>Nama Karyawan:</strong></td><td>${emp.name}</td></tr>
            <tr><td><strong>Departemen:</strong></td><td>${emp.departmentName}</td></tr>
            <tr><td><strong>Jabatan:</strong></td><td>${emp.jobTitle || "-"}</td></tr>
            <tr><td><strong>Nomor Induk:</strong></td><td>${emp.employeeNo || emp.pin}</td></tr>
          </table>
          <div style="background-color: #f8fafc; padding: 10px; border-radius: 6px; font-size: 12px; margin-bottom: 15px;">
            <strong>Ringkasan Kehadiran:</strong> Hari Kerja: ${att.workingDays} | Hadir: ${att.presentDays} | Sakit: ${att.sickDays} | Izin: ${att.permissionDays} | Mangkir: ${att.absentDays} | Terlambat: ${att.totalLateMin} Menit
          </div>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin-bottom: 15px;">
            <tr style="border-bottom: 1px solid #e2e8f0;"><th style="text-align: left; padding: 6px 0;">Komponen Pendapatan</th><th style="text-align: right;">Jumlah</th></tr>
            <tr><td>Gaji Pokok</td><td style="text-align: right;">${formatRupiah(baseSalary)}</td></tr>
            <tr><td>Tunjangan</td><td style="text-align: right;">${formatRupiah(allowance)}</td></tr>
            <tr><td>Lembur & Bonus</td><td style="text-align: right;">${formatRupiah(overtimePay + bonus + otherEarnings)}</td></tr>
            <tr style="font-weight: bold; border-top: 1px solid #cbd5e1;"><td>Total Pendapatan</td><td style="text-align: right;">${formatRupiah(grossTotal)}</td></tr>
          </table>
          <table style="width: 100%; font-size: 13px; border-collapse: collapse; margin-bottom: 15px;">
            <tr style="border-bottom: 1px solid #e2e8f0;"><th style="text-align: left; padding: 6px 0;">Komponen Potongan</th><th style="text-align: right;">Jumlah</th></tr>
            <tr><td>Potongan Mangkir/Absen</td><td style="text-align: right;">${formatRupiah(deductionAbsent)}</td></tr>
            <tr><td>Potongan Terlambat</td><td style="text-align: right;">${formatRupiah(deductionLate)}</td></tr>
            <tr><td>BPJS & Kasbon & Lainnya</td><td style="text-align: right;">${formatRupiah(deductionBpjs + deductionLoan + otherDeductions)}</td></tr>
            <tr style="font-weight: bold; border-top: 1px solid #cbd5e1;"><td>Total Potongan</td><td style="text-align: right;">${formatRupiah(deductionTotal)}</td></tr>
          </table>
          <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 12px; border-radius: 6px; text-align: center; margin-top: 15px;">
            <div style="font-size: 12px; font-weight: bold; color: #166534;">GAJI BERSIH YANG DITERIMA:</div>
            <div style="font-size: 20px; font-weight: bold; color: #15803d; margin-top: 4px;">${formatRupiah(netTotal)}</div>
          </div>
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 20px;">Diterbitkan oleh HRIS James Boogie.</p>
        </div>
      `;

      const res = await sendPayslipEmail({
        employeeName: emp.name,
        recipientEmail: emailTarget.trim(),
        periodStr: periodLabel,
        netTotal,
        payslipHtml: htmlContent,
      });

      if (res.success) {
        setFeedback({ type: "success", text: res.message });
        setEmailModalOpen(false);
      } else {
        setFeedback({ type: "error", text: res.message || "Gagal mengirim email." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || "Terjadi kesalahan pengiriman email." });
    } finally {
      setEmailLoading(false);
    }
  };

  const selectedEmp = data.selectedEmployee;
  const att = data.attendanceSummary;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
            Penggajian & Slip Gaji (Payroll)
          </h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Kelola rincian gaji, komponen tunjangan, potongan kehadiran, dan unduh slip gaji resmi.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!selectedEmp || isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2 disabled:opacity-50"
          >
            <svg className="w-4 h-4 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Unduh PDF Slip</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEmailTarget("");
              setEmailModalOpen(true);
            }}
            disabled={!selectedEmp || isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2 disabled:opacity-50"
          >
            <svg className="w-4 h-4 text-sky-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Kirim via Email</span>
          </button>

          <button
            type="button"
            onClick={handleSavePayroll}
            disabled={!selectedEmp || saveLoading || isPending}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2 disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
            </svg>
            <span>{saveLoading ? "Menyimpan..." : "Simpan Payroll"}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-3 rounded-md border text-xs font-medium flex items-center justify-between ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-900 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100 font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Control Panel: Employee & Month Selectors */}
      <section
        aria-label="Pilih Periode dan Karyawan"
        className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="payroll-emp" className="block font-semibold text-[var(--foreground)] mb-1">
              Pilih Karyawan:
            </label>
            <select
              id="payroll-emp"
              value={selectedEmpId}
              onChange={(e) => handlePeriodOrEmpChange(e.target.value, year, month)}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)] font-medium"
            >
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} (NIK: {e.employeeNo || e.pin}) - {e.departmentName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="payroll-month" className="block font-semibold text-[var(--foreground)] mb-1">
              Periode Bulan & Tahun:
            </label>
            <input
              id="payroll-month"
              type="month"
              value={`${year}-${String(month).padStart(2, "0")}`}
              onChange={(e) => {
                if (e.target.value && /^\d{4}-\d{2}$/.test(e.target.value)) {
                  const [y, m] = e.target.value.split("-").map(Number);
                  handlePeriodOrEmpChange(selectedEmpId, y, m);
                }
              }}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)] font-mono font-medium"
            />
          </div>

          <div className="flex flex-col justify-end">
            {selectedEmp && (
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/40 border border-[var(--border)] flex items-center justify-between">
                <div>
                  <div className="font-bold text-[var(--foreground)] truncate">{selectedEmp.name}</div>
                  <div className="text-[11px] text-[var(--muted)] truncate">
                    {selectedEmp.jobTitle || selectedEmp.departmentName}
                  </div>
                </div>
                <Link
                  href={`/employees/${selectedEmp.id}`}
                  className="text-xs text-[var(--brand)] hover:underline font-semibold shrink-0"
                >
                  Detail Profil →
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Auto Attendance Summary Banner */}
      <section
        aria-label="Ringkasan Absensi Otomatis"
        className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-2.5"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)]/70 pb-2">
          <h2 className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">
            Hasil Rekap Absensi ({periodLabel})
          </h2>
          <span className="text-[11px] text-[var(--muted)]">
            Terkoneksi otomatis dari mesin absensi & penyesuaian status
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1 text-xs">
          {/* Hari Kerja */}
          <div className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-[var(--muted)]">Hari Kerja</span>
              <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-[var(--foreground)]">
                {att.workingDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Jadwal kerja aktif</div>
            </div>
          </div>

          {/* Hadir */}
          <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Hadir</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                {att.presentDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {att.onTimeDays} Tepat, {att.lateDays} Telat
              </div>
            </div>
          </div>

          {/* Sakit */}
          <div className="p-3.5 rounded-lg border border-purple-200 dark:border-purple-900/60 bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-purple-700 dark:text-purple-400">Sakit (S)</span>
              <span className="w-2 h-2 rounded-full bg-purple-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-purple-700 dark:text-purple-400">
                {att.sickDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Izin sakit resmi</div>
            </div>
          </div>

          {/* Izin */}
          <div className="p-3.5 rounded-lg border border-sky-200 dark:border-sky-900/60 bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-400">Izin (I)</span>
              <span className="w-2 h-2 rounded-full bg-sky-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-sky-700 dark:text-sky-400">
                {att.permissionDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Izin keperluan</div>
            </div>
          </div>

          {/* Mangkir */}
          <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">Mangkir (A)</span>
              <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-rose-700 dark:text-rose-400">
                {att.absentDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Tanpa keterangan</div>
            </div>
          </div>

          {/* Keterlambatan */}
          <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-[var(--card-bg)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Keterlambatan</span>
              <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400">
                {att.totalLateMin}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Mnt</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Total terlambat</div>
            </div>
          </div>
        </div>
      </section>

      {/* Salary & Deductions Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Earnings Column */}
        <section
          aria-label="Komponen Pendapatan"
          className="p-5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
            <h2 className="text-sm font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
              <span>(+) Komponen Pendapatan (Penerimaan)</span>
            </h2>
            <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
              {formatRupiah(grossTotal)}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="earning-base" className="block font-semibold text-[var(--foreground)] mb-1">
                Gaji Pokok (Rp):
              </label>
              <input
                id="earning-base"
                type="number"
                min="0"
                step="1000"
                value={baseSalary || ""}
                onChange={(e) => setBaseSalary(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="earning-allowance" className="block font-semibold text-[var(--foreground)] mb-1">
                Tunjangan Jabatan / Makan / Transport (Rp):
              </label>
              <input
                id="earning-allowance"
                type="number"
                min="0"
                step="1000"
                value={allowance || ""}
                onChange={(e) => setAllowance(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="earning-overtime" className="block font-semibold text-[var(--foreground)] mb-1">
                Uang Lembur (Rp):
              </label>
              <input
                id="earning-overtime"
                type="number"
                min="0"
                step="1000"
                value={overtimePay || ""}
                onChange={(e) => setOvertimePay(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="earning-bonus" className="block font-semibold text-[var(--foreground)] mb-1">
                Bonus / Insentif Kinerja (Rp):
              </label>
              <input
                id="earning-bonus"
                type="number"
                min="0"
                step="1000"
                value={bonus || ""}
                onChange={(e) => setBonus(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="earning-other" className="block font-semibold text-[var(--foreground)] mb-1">
                Tambahan / Pendapatan Lainnya (Rp):
              </label>
              <input
                id="earning-other"
                type="number"
                min="0"
                step="1000"
                value={otherEarnings || ""}
                onChange={(e) => setOtherEarnings(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>
          </div>
        </section>

        {/* Deductions Column */}
        <section
          aria-label="Komponen Potongan"
          className="p-5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
            <h2 className="text-sm font-bold text-rose-800 dark:text-rose-400 flex items-center gap-1.5">
              <span>(-) Komponen Potongan (Deductions)</span>
            </h2>
            <span className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-300">
              {formatRupiah(deductionTotal)}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="deduct-absent" className="font-semibold text-[var(--foreground)]">
                  Potongan Mangkir / Absen (Rp):
                </label>
                {att.absentDays > 0 && (
                  <span className="text-[11px] text-rose-600 font-medium">
                    {att.absentDays} hari mangkir terdeteksi
                  </span>
                )}
              </div>
              <input
                id="deduct-absent"
                type="number"
                min="0"
                step="1000"
                value={deductionAbsent || ""}
                onChange={(e) => setDeductionAbsent(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="deduct-late" className="font-semibold text-[var(--foreground)]">
                  Potongan Terlambat (Rp):
                </label>
                {att.totalLateMin > 0 && (
                  <span className="text-[11px] text-amber-600 font-medium">
                    {att.totalLateMin} menit keterlambatan
                  </span>
                )}
              </div>
              <input
                id="deduct-late"
                type="number"
                min="0"
                step="1000"
                value={deductionLate || ""}
                onChange={(e) => setDeductionLate(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="deduct-bpjs" className="block font-semibold text-[var(--foreground)] mb-1">
                Potongan BPJS Ketenagakerjaan / Kesehatan (Rp):
              </label>
              <input
                id="deduct-bpjs"
                type="number"
                min="0"
                step="1000"
                value={deductionBpjs || ""}
                onChange={(e) => setDeductionBpjs(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="deduct-loan" className="block font-semibold text-[var(--foreground)] mb-1">
                Kasbon / Pinjaman Karyawan (Rp):
              </label>
              <input
                id="deduct-loan"
                type="number"
                min="0"
                step="1000"
                value={deductionLoan || ""}
                onChange={(e) => setDeductionLoan(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="deduct-other" className="block font-semibold text-[var(--foreground)] mb-1">
                Potongan Lainnya / PPh21 (Rp):
              </label>
              <input
                id="deduct-other"
                type="number"
                min="0"
                step="1000"
                value={otherDeductions || ""}
                onChange={(e) => setOtherDeductions(Number(e.target.value) || 0)}
                placeholder="0"
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Net Total (Take Home Pay) Summary Card */}
      <section
        aria-label="Ringkasan Gaji Bersih"
        className="p-5 rounded-md border border-emerald-300 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider">
            Total Gaji Bersih Diterima (Take Home Pay)
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono">
            {formatRupiah(netTotal)}
          </div>
          <div className="text-xs text-[var(--muted)]">
            Total Pendapatan ({formatRupiah(grossTotal)}) - Total Potongan ({formatRupiah(deductionTotal)})
          </div>
        </div>

        <div className="w-full md:w-80">
          <label htmlFor="payroll-notes" className="block text-xs font-semibold text-[var(--foreground)] mb-1">
            Catatan Tambahan untuk Slip:
          </label>
          <input
            id="payroll-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Ditransfer tanggal 25 via BCA..."
            className="w-full px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--card-bg)] text-xs text-[var(--foreground)] outline-hidden focus:border-[var(--brand)]"
          />
        </div>
      </section>

      {/* Month Saved Payroll Records Table */}
      <section
        aria-label="Riwayat Slip Gaji Bulan Ini"
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              Riwayat Slip Gaji Tersimpan ({periodLabel})
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Daftar karyawan yang slip gajinya sudah dihitung dan tersimpan di database.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[var(--muted)]">
            {data.monthRecords.length} slip tersimpan
          </span>
        </div>

        {data.monthRecords.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[var(--muted)]">
            Belum ada slip gaji yang tersimpan untuk periode {periodLabel}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-4 py-3">Nama Pegawai</th>
                  <th scope="col" className="px-4 py-3">Departemen & Jabatan</th>
                  <th scope="col" className="px-4 py-3 text-right">Gaji Kotor</th>
                  <th scope="col" className="px-4 py-3 text-right">Potongan</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">Take Home Pay</th>
                  <th scope="col" className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.monthRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[var(--border)]/30 transition-colors">
                    <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                      {rec.employeeName}
                      <div className="text-[11px] font-mono text-[var(--muted)] font-normal">
                        NIK: {rec.employeeNo}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">
                      <div>{rec.departmentName}</div>
                      {rec.jobTitle && <div className="text-[11px]">{rec.jobTitle}</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--foreground)]">
                      {formatRupiah(rec.grossTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-rose-700 dark:text-rose-400">
                      {formatRupiah(rec.deductionTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(rec.netTotal)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handlePeriodOrEmpChange(rec.employeeId, year, month)}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors"
                      >
                        Pilih & Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Email Dispatch Modal */}
      {emailModalOpen && selectedEmp && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-[var(--foreground)]">
                  Kirim Slip Gaji via Email
                </h3>
                <p className="text-[var(--muted)] mt-0.5">
                  Periode {periodLabel} untuk {selectedEmp.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="email-input" className="block font-semibold text-[var(--foreground)] mb-1">
                  Alamat Email Penerima:
                </label>
                <input
                  id="email-input"
                  type="email"
                  required
                  value={emailTarget}
                  onChange={(e) => setEmailTarget(e.target.value)}
                  placeholder="Contoh: karyawan@jamesboogie.com"
                  className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] text-xs outline-hidden focus:border-[var(--brand)]"
                />
              </div>

              <div className="p-3 rounded bg-slate-50 dark:bg-slate-900/40 border border-[var(--border)] space-y-1 text-[11px] text-[var(--muted)]">
                <div>
                  Karyawan: <strong className="text-[var(--foreground)]">{selectedEmp.name}</strong>
                </div>
                <div>
                  Total Gaji Bersih: <strong className="text-emerald-700 font-mono">{formatRupiah(netTotal)}</strong>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                disabled={emailLoading}
                className="px-3 py-1.5 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={emailLoading || !emailTarget.trim()}
                className="px-4 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {emailLoading ? "Mengirim..." : "Kirim Email"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PayrollSkeleton() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto animate-pulse">
      <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-64 mb-2" />
      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-96 mb-6" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-lg" />
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-lg lg:col-span-2" />
      </div>
    </div>
  );
}
