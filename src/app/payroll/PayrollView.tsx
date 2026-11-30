"use client";

// Interactive Payroll & WhatsApp Text Slip Generator
// Allows selecting employee, period, auto-computing attendance summary,
// live formatted salary & deduction inputs, auto-calculated net total,
// 1-click WhatsApp monospace copy formatting, and VPS database persistence.
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PayrollDataResult,
  getPayrollData,
  savePayrollRecord,
} from "./actions";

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

  // Komponen Pendapatan (selalu mulai dari nol / kosong)
  const [baseSalary, setBaseSalary] = useState<number>(0);
  const [overtimePay, setOvertimePay] = useState<number>(0);

  // Komponen Potongan
  const [deductionAbsent, setDeductionAbsent] = useState<number>(0);
  const [deductionLoan, setDeductionLoan] = useState<number>(0);
  const [deductionSavings, setDeductionSavings] = useState<number>(0);

  // Status Keuangan Tambahan
  const [remainingLoan, setRemainingLoan] = useState<number>(0);
  const [totalSavings, setTotalSavings] = useState<number>(0);

  // Lembur Jam & Catatan
  const [overtimeHours, setOvertimeHours] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");

  // Override Kehadiran Manual (misal untuk dinas luar / lapangan)
  const [enableAttendanceOverride, setEnableAttendanceOverride] = useState<boolean>(false);
  const [overridePresentDays, setOverridePresentDays] = useState<number | null>(null);
  const [overrideSickDays, setOverrideSickDays] = useState<number | null>(null);
  const [overridePermissionDays, setOverridePermissionDays] = useState<number | null>(null);
  const [overrideAbsentDays, setOverrideAbsentDays] = useState<number | null>(null);

  // Feedback State
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [saveLoading, setSaveLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Perhitungan Keuangan
  const grossTotal = baseSalary + overtimePay;
  const deductionTotal = deductionAbsent + deductionLoan + deductionSavings;
  const netTotal = Math.max(0, grossTotal - deductionTotal);
  const workingDaysCount = data.attendanceSummary.workingDays;
  const exactDailySalary = workingDaysCount > 0 ? baseSalary / workingDaysCount : 0;
  const dailySalary = Math.floor(exactDailySalary);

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

  const shortMonthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agt",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];

  const periodLabel = `${monthNames[month - 1]} ${year}`;

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const formatThousand = (val: number): string => {
    if (!val) return "";
    return new Intl.NumberFormat("id-ID").format(val);
  };

  const parseDigits = (str: string): number => {
    const clean = str.replace(/\D/g, "");
    return clean ? parseInt(clean, 10) : 0;
  };

  const selectedEmp = data.selectedEmployee;
  const att = data.attendanceSummary;

  const effectivePresentDays = enableAttendanceOverride ? (overridePresentDays ?? att.presentDays) : att.presentDays;
  const effectiveSickDays = enableAttendanceOverride ? (overrideSickDays ?? att.sickDays) : att.sickDays;
  const effectivePermissionDays = enableAttendanceOverride ? (overridePermissionDays ?? att.permissionDays) : att.permissionDays;
  const effectiveAbsentDays = enableAttendanceOverride ? (overrideAbsentDays ?? att.absentDays) : att.absentDays;
  const hasAttendanceOverride =
    enableAttendanceOverride &&
    (overridePresentDays !== null ||
      overrideSickDays !== null ||
      overridePermissionDays !== null ||
      overrideAbsentDays !== null);

  const formatWaVal = (val: number): string => {
    if (!val || val <= 0) return "-".padStart(10);
    return new Intl.NumberFormat("id-ID").format(val).padStart(10);
  };

  const generateWhatsAppSlipText = (): string => {
    if (!selectedEmp) return "";
    const mStr = shortMonthNames[month - 1] || "Okt";
    const line1 = `${mStr} ${year}`;
    const bankPart = selectedEmp.bankAccount?.trim() ? ` - ${selectedEmp.bankAccount.trim()}` : "";
    const line2 = `${selectedEmp.employeeNo || selectedEmp.pin} - ${selectedEmp.name}${bankPart}`;

    const lineGaji = `Gaji           : ${formatWaVal(baseSalary)}`;
    const lineLembur = `Lembur         : ${formatWaVal(overtimePay)}`;

    const linePotAbsen = `Pot Absen      : ${formatWaVal(deductionAbsent)}`;
    const linePotPinjaman = `Pot Pinjaman   : ${formatWaVal(deductionLoan)}`;
    const linePotTabungan = `Pot Tabungan   : ${formatWaVal(deductionSavings)}`;

    const lineSisaTunggakan = `Sisa Tunggakan : ${formatWaVal(remainingLoan)}`;
    const lineTotalTabungan = `Total Tabungan : ${formatWaVal(totalSavings)}`;

    const lineGajiBersih = `Gaji Bersih    : ${formatWaVal(netTotal)}`;

    const lineMasuk = `Masuk            : ${effectivePresentDays > 0 ? String(effectivePresentDays) : "-"}`;
    const lineSakit = `Sakit            : ${effectiveSickDays > 0 ? String(effectiveSickDays) : "-"}`;
    const lineLemburJam = `Lembur           : ${overtimeHours > 0 ? `${overtimeHours} jam` : "-"}`;
    const lineAbsen = `Absen            : ${effectiveAbsentDays > 0 ? String(effectiveAbsentDays) : "-"}`;
    const lineKurangJam = `Kurang Jam/Telat : ${att.lateDays > 0 ? `${att.lateDays} hari` : "-"}`;

    const lineCatatan = `Catatan          : ${notes.trim() || "-"}`;

    return [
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
      lineLemburJam,
      lineAbsen,
      lineKurangJam,
      "",
      lineCatatan,
    ].join("\n");
  };

  const resetForm = () => {
    setBaseSalary(0);
    setOvertimePay(0);
    setDeductionAbsent(0);
    setDeductionLoan(0);
    setDeductionSavings(0);
    setRemainingLoan(0);
    setTotalSavings(0);
    setOvertimeHours(0);
    setNotes("");
    setEnableAttendanceOverride(false);
    setOverridePresentDays(null);
    setOverrideSickDays(null);
    setOverridePermissionDays(null);
    setOverrideAbsentDays(null);
  };

  const handlePeriodOrEmpChange = (newEmpId: string, newYear: number, newMonth: number) => {
    setSelectedEmpId(newEmpId);
    setYear(newYear);
    setMonth(newMonth);
    setFeedback(null);
    setCopied(false);
    resetForm();

    router.push(`/payroll?employeeId=${newEmpId}&year=${newYear}&month=${newMonth}`);

    startTransition(async () => {
      const refreshed = await getPayrollData({
        employeeId: newEmpId,
        year: newYear,
        month: newMonth,
      });
      setData(refreshed);
      resetForm();
    });
  };

  const handleSavePayroll = async (showFeedback = true) => {
    if (!data.selectedEmployee) return;
    setSaveLoading(true);
    if (showFeedback) setFeedback(null);

    try {
      const waText = generateWhatsAppSlipText();
      const res = await savePayrollRecord({
        employeeId: data.selectedEmployee.id,
        periodYear: year,
        periodMonth: month,
        workingDays: data.attendanceSummary.workingDays,
        presentDays: effectivePresentDays,
        sickDays: effectiveSickDays,
        permissionDays: effectivePermissionDays,
        absentDays: effectiveAbsentDays,
        lateMinutes: data.attendanceSummary.totalLateMin,
        overtimeHours,
        baseSalary,
        allowance: 0,
        overtimePay,
        bonus: 0,
        otherEarnings: 0,
        deductionLate: 0,
        deductionAbsent,
        deductionBpjs: 0,
        deductionLoan,
        deductionSavings,
        otherDeductions: 0,
        remainingLoan,
        totalSavings,
        grossTotal,
        deductionTotal,
        netTotal,
        whatsappSlipText: waText,
        notes: notes.trim() || undefined,
      });

      if (res.success) {
        if (showFeedback) {
          setFeedback({
            type: "success",
            text: `Data payroll untuk ${data.selectedEmployee.name} periode ${periodLabel} berhasil disimpan ke database.`,
          });
        }
      } else {
        if (showFeedback) {
          setFeedback({
            type: "error",
            text: res.error || "Gagal menyimpan data payroll.",
          });
        }
      }
    } catch (err: unknown) {
      if (showFeedback) {
        setFeedback({ type: "error", text: err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan." });
      }
    } finally {
      setSaveLoading(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    const text = generateWhatsAppSlipText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      // Auto-save to database in background
      await handleSavePayroll(false);
      // Reset form and slip to zero / blank so HR can input next record from scratch
      resetForm();
    } catch {
      // Fallback copy using textarea
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
      await handleSavePayroll(false);
      resetForm();
    }
  };

  const waTextPreview = generateWhatsAppSlipText();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="pb-4 border-b border-[var(--border)]">
        <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
          Penggajian & Slip Gaji (Payroll)
        </h1>
        <p className="text-xs text-[var(--muted)] mt-0.5">
          Format teks siap salin untuk WhatsApp dan tersimpan otomatis ke database VPS saat disalin.
        </p>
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
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/40 border border-[var(--border)] flex items-center justify-between">
                <div>
                  <div className="font-bold text-[var(--foreground)] truncate">{selectedEmp.name}</div>
                  <div className="text-[11px] text-[var(--muted)] truncate font-mono">
                    Rekening: <strong className="text-[var(--foreground)]">{selectedEmp.bankAccount || "Belum diisi"}</strong>
                  </div>
                </div>
                <Link
                  href={`/employees/${selectedEmp.id}`}
                  className="text-xs text-[var(--brand)] hover:underline font-semibold shrink-0 ml-2"
                >
                  Edit Profil →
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
                {effectivePresentDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {overridePresentDays !== null ? "Override manual" : `${att.onTimeDays} Tepat, ${att.lateDays} Telat`}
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
                {effectiveSickDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {overrideSickDays !== null ? "Override manual" : "Izin sakit resmi"}
              </div>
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
                {effectivePermissionDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {overridePermissionDays !== null ? "Override manual" : "Izin keperluan"}
              </div>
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
                {effectiveAbsentDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {overrideAbsentDays !== null ? "Override manual" : "Tanpa keterangan"}
              </div>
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
                {att.lateDays}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">Total hari terlambat</div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid: Form Inputs & WhatsApp Monospace Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Section: Form Inputs (8 Columns) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Earnings Column */}
            <section
              aria-label="Komponen Pendapatan"
              className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3 text-xs"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <h2 className="text-sm font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>Pendapatan</span>
                </h2>
                <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  {formatRupiah(grossTotal)}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="earning-base" className="block font-semibold text-[var(--foreground)] mb-1">
                    Gaji Pokok :
                  </label>
                  <input
                    id="earning-base"
                    type="text"
                    inputMode="numeric"
                    value={formatThousand(baseSalary)}
                    onChange={(e) => setBaseSalary(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                  />
                </div>

                {/* Display Gaji Harian Otomatis */}
                <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--background)]/70 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--foreground)]">
                      Gaji Harian
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">
                      Otomatis dibagi {workingDaysCount} hari kerja
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(dailySalary)}
                    </span>
                    <span className="text-[10px] text-[var(--muted)] ml-1">/ hari</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="earning-overtime" className="block font-semibold text-[var(--foreground)] mb-1">
                    Lembur :
                  </label>
                  <input
                    id="earning-overtime"
                    type="text"
                    inputMode="numeric"
                    value={formatThousand(overtimePay)}
                    onChange={(e) => setOvertimePay(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                  />
                  {dailySalary > 0 && (
                    <div className="mt-1">
                      <button
                        type="button"
                        onClick={() => setOvertimePay((prev) => prev + dailySalary)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--brand)] hover:underline"
                      >
                        <span>+ Tambah 1 hari lembur ({formatRupiah(dailySalary)})</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Deductions Column */}
            <section
              aria-label="Komponen Potongan"
              className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3 text-xs"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <h2 className="text-sm font-bold text-rose-800 dark:text-rose-400 flex items-center gap-1.5">
                  <span>Potongan</span>
                </h2>
                <span className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-300">
                  {formatRupiah(deductionTotal)}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="deduct-absent" className="font-semibold text-[var(--foreground)]">
                      Pot. Absen :
                    </label>
                    {effectiveAbsentDays > 0 && (
                      <span className="text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                        {effectiveAbsentDays} hari mangkir
                      </span>
                    )}
                  </div>
                  <input
                    id="deduct-absent"
                    type="text"
                    inputMode="numeric"
                    value={formatThousand(deductionAbsent)}
                    onChange={(e) => setDeductionAbsent(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                  />
                  {effectiveAbsentDays > 0 && baseSalary > 0 && workingDaysCount > 0 && (
                    <div className="mt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const calculated = Math.round(exactDailySalary * effectiveAbsentDays);
                          setDeductionAbsent(calculated);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--brand)] hover:underline"
                      >
                        <span>Hitung proporsional ({effectiveAbsentDays} hari): {formatRupiah(Math.round(exactDailySalary * effectiveAbsentDays))}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="deduct-loan" className="block font-semibold text-[var(--foreground)] mb-1">
                    Pot. Pinjaman :
                  </label>
                  <input
                    id="deduct-loan"
                    type="text"
                    inputMode="numeric"
                    value={formatThousand(deductionLoan)}
                    onChange={(e) => setDeductionLoan(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                  />
                </div>

                <div>
                  <label htmlFor="deduct-savings" className="block font-semibold text-[var(--foreground)] mb-1">
                    Pot. Tabungan :
                  </label>
                  <input
                    id="deduct-savings"
                    type="text"
                    inputMode="numeric"
                    value={formatThousand(deductionSavings)}
                    onChange={(e) => setDeductionSavings(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Override Kehadiran Manual (Dinas / Lapangan) */}
          <section
            aria-label="Override Kehadiran Manual"
            className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3 text-xs"
          >
            <div className={`flex flex-wrap items-center justify-between gap-2 ${enableAttendanceOverride ? "border-b border-[var(--border)] pb-2.5" : ""}`}>
              <label
                htmlFor="toggle-attendance-override"
                className="inline-flex items-center gap-2.5 cursor-pointer select-none"
              >
                <input
                  id="toggle-attendance-override"
                  type="checkbox"
                  checked={enableAttendanceOverride}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnableAttendanceOverride(checked);
                    if (!checked) {
                      setOverridePresentDays(null);
                      setOverrideSickDays(null);
                      setOverridePermissionDays(null);
                      setOverrideAbsentDays(null);
                    }
                  }}
                  className="w-4 h-4 rounded border-[var(--border)] text-[var(--brand)] focus:ring-[var(--brand)]"
                />
                <span className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">
                  Override Kehadiran Manual
                </span>
                {hasAttendanceOverride && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Override Aktif
                  </span>
                )}
              </label>

              {enableAttendanceOverride && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOverridePresentDays(workingDaysCount);
                      setOverrideSickDays(0);
                      setOverridePermissionDays(0);
                      setOverrideAbsentDays(0);
                      setDeductionAbsent(0);
                    }}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors"
                  >
                    Hadir Penuh ({workingDaysCount} Hari)
                  </button>
                  {hasAttendanceOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setOverridePresentDays(null);
                        setOverrideSickDays(null);
                        setOverridePermissionDays(null);
                        setOverrideAbsentDays(null);
                      }}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold border border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)]/40 transition-colors"
                    >
                      Reset Otomatis
                    </button>
                  )}
                </div>
              )}
            </div>

            {enableAttendanceOverride && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="override-present" className="block font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                      Hadir (Hari) :
                    </label>
                    <input
                      id="override-present"
                      type="number"
                      min={0}
                      max={31}
                      value={effectivePresentDays}
                      onChange={(e) => {
                        const val = e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                        setOverridePresentDays(val);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>

                  <div>
                    <label htmlFor="override-sick" className="block font-semibold text-purple-700 dark:text-purple-400 mb-1">
                      Sakit (Hari) :
                    </label>
                    <input
                      id="override-sick"
                      type="number"
                      min={0}
                      max={31}
                      value={effectiveSickDays}
                      onChange={(e) => {
                        const val = e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                        setOverrideSickDays(val);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>

                  <div>
                    <label htmlFor="override-permission" className="block font-semibold text-sky-700 dark:text-sky-400 mb-1">
                      Izin (Hari) :
                    </label>
                    <input
                      id="override-permission"
                      type="number"
                      min={0}
                      max={31}
                      value={effectivePermissionDays}
                      onChange={(e) => {
                        const val = e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                        setOverridePermissionDays(val);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>

                  <div>
                    <label htmlFor="override-absent" className="block font-semibold text-rose-700 dark:text-rose-400 mb-1">
                      Absen (Hari) :
                    </label>
                    <input
                      id="override-absent"
                      type="number"
                      min={0}
                      max={31}
                      value={effectiveAbsentDays}
                      onChange={(e) => {
                        const val = e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                        setOverrideAbsentDays(val);
                      }}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                    />
                  </div>
                </div>

                <p className="text-[10px] text-[var(--muted)]">
                  Ubah angka di atas jika karyawan sedang dinas luar / lapangan agar slip gaji dan potongan absen langsung menyesuaikan.
                </p>
              </>
            )}
          </section>

          {/* Status Keuangan Karyawan & Catatan */}
          <section
            aria-label="Status Keuangan Karyawan dan Catatan"
            className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3 text-xs"
          >
            <h2 className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider border-b border-[var(--border)] pb-2">
              Status Tunggakan, Tabungan & Catatan
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="remaining-loan" className="block font-semibold text-[var(--foreground)] mb-1">
                  Sisa Pinjaman :
                </label>
                <input
                  id="remaining-loan"
                  type="text"
                  inputMode="numeric"
                  value={formatThousand(remainingLoan)}
                  onChange={(e) => setRemainingLoan(parseDigits(e.target.value))}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                />
                <p className="text-[10px] text-[var(--muted)] mt-1">Sisa saldo pinjaman belum lunas</p>
              </div>

              <div>
                <label htmlFor="total-savings" className="block font-semibold text-[var(--foreground)] mb-1">
                  Total Tabungan :
                </label>
                <input
                  id="total-savings"
                  type="text"
                  inputMode="numeric"
                  value={formatThousand(totalSavings)}
                  onChange={(e) => setTotalSavings(parseDigits(e.target.value))}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                />
                <p className="text-[10px] text-[var(--muted)] mt-1">Saldo tabungan terkumpul</p>
              </div>

              <div>
                <label htmlFor="overtime-hours" className="block font-semibold text-[var(--foreground)] mb-1">
                  Lembur Jam (Opsional):
                </label>
                <input
                  id="overtime-hours"
                  type="number"
                  min="0"
                  step="0.5"
                  value={overtimeHours || ""}
                  onChange={(e) => setOvertimeHours(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] font-mono text-xs focus:border-[var(--brand)] outline-hidden"
                />
                <p className="text-[10px] text-[var(--muted)] mt-1">Untuk rincian baris Lembur</p>
              </div>
            </div>

            <div className="pt-2">
              <label htmlFor="payroll-notes" className="block font-semibold text-[var(--foreground)] mb-1">
                Catatan Slip Gaji:
              </label>
              <input
                id="payroll-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Ditransfer via BCA, potongan kasbon ke-2..."
                className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] text-xs focus:border-[var(--brand)] outline-hidden"
              />
            </div>
          </section>

          {/* Gaji Bersih Display Bar */}
          <div className="p-4 rounded-md border border-emerald-300 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider">
                Total Gaji Bersih (Take Home Pay)
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono">
                {formatRupiah(netTotal)}
              </div>
            </div>
            <div className="text-xs text-[var(--muted)] sm:text-right">
              {formatRupiah(grossTotal)} - {formatRupiah(deductionTotal)}
            </div>
          </div>
        </div>

        {/* Right Section: Live WhatsApp Monospace Text Preview & Copy Box (5 Columns) */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">
                  Payroll Details
                </h3>
              </div>

              <button
                type="button"
                onClick={handleCopyWhatsApp}
                disabled={!selectedEmp || saveLoading || isPending}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-all focus-visible:outline-2 ${
                  copied
                    ? "bg-emerald-600 text-white"
                    : "bg-[var(--brand)] hover:opacity-90 text-white"
                }`}
              >
                {copied ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                    </svg>
                    <span>{saveLoading ? "..." : "Salin Teks"}</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-[var(--muted)]">
              Klik tombol <strong>Salin Teks</strong> untuk menyalin ke WhatsApp.
            </p>

            {/* Monospace Code Display (Strictly unselectable) */}
            <div className="relative">
              <pre
                className="p-3.5 rounded-md bg-slate-900 text-emerald-400 font-mono text-[11px] leading-relaxed whitespace-pre overflow-x-auto border border-slate-800 select-none cursor-default"
                style={{
                  userSelect: "none",
                  WebkitUserSelect: "none",
                  MozUserSelect: "none",
                  msUserSelect: "none",
                }}
                onMouseDown={(e) => e.preventDefault()}
                onCopy={(e) => e.preventDefault()}
                onCut={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                title="Salin Teks di atas."
              >
                {waTextPreview}
              </pre>
            </div>

            {copied && (
              <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium text-center animate-fade-in flex items-center justify-center gap-1.5">
                <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
                <span>Format slip berhasil disalin</span>
              </div>
            )}
          </div>
        </div>
      </div>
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
