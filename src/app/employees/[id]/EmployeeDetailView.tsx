"use client";

// Employee Detail View Component
// Shows photo, nomor induk, profile header, monthly attendance calendar, and adjustments audit history.
// Month selection is preserved in the URL (?m=YYYY-MM).
// Governing Rule: R-02 (no em dashes)

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { id } from "@/lib/i18n/id";
import {
  CalendarDayItem,
  EmployeeDetailResult,
  getEmployeeDetail,
  adjustEmployeeDayStatus,
} from "../actions";
import { EmployeeAvatar } from "@/components/EmployeeAvatar";
import { EmployeeEditModal } from "@/components/EmployeeEditModal";

interface EmployeeDetailViewProps {
  initialData: EmployeeDetailResult;
  employeeId: string;
}

export function EmployeeDetailView({ initialData, employeeId }: EmployeeDetailViewProps) {
  const [data, setData] = useState<EmployeeDetailResult>(initialData);
  const [year, setYear] = useState<number>(initialData.year);
  const [month, setMonth] = useState<number>(initialData.month);
  const [isPending, startTransition] = useTransition();
  const [isEditOpen, setIsEditOpen] = useState(false);

  const [dayStatusModal, setDayStatusModal] = useState<{
    isOpen: boolean;
    day: CalendarDayItem | null;
    selectedType: "SAKIT" | "IZIN" | "LIBUR" | "HADIR";
    checkInTime: string;
    checkOutTime: string;
    reason: string;
  }>({
    isOpen: false,
    day: null,
    selectedType: "SAKIT",
    checkInTime: "08:00",
    checkOutTime: "17:00",
    reason: "",
  });
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const router = useRouter();

  const handleMonthChange = (newYear: number, newMonth: number) => {
    setYear(newYear);
    setMonth(newMonth);

    const mQuery = `${newYear}-${String(newMonth).padStart(2, "0")}`;
    router.push(`/employees/${employeeId}?m=${mQuery}`);

    startTransition(async () => {
      const refreshed = await getEmployeeDetail(employeeId, newYear, newMonth);
      setData(refreshed);
    });
  };

  const handleMonthInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; // YYYY-MM
    if (/^\d{4}-\d{2}$/.test(val)) {
      const [y, m] = val.split("-").map((v) => parseInt(v, 10));
      handleMonthChange(y, m);
    }
  };

  const handlePrevMonth = () => {
    if (month === 1) {
      handleMonthChange(year - 1, 12);
    } else {
      handleMonthChange(year, month - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      handleMonthChange(year + 1, 1);
    } else {
      handleMonthChange(year, month + 1);
    }
  };

  const employee = data.employee;

  if (!employee) {
    return (
      <div className="p-8 text-center border border-[var(--border)] rounded-md bg-[var(--card-bg)]">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          Karyawan tidak ditemukan
        </h2>
        <Link
          href="/employees"
          className="inline-flex mt-4 min-h-[44px] px-4 py-2 text-xs font-semibold rounded bg-[var(--brand)] text-white"
        >
          {id.employees.backToList}
        </Link>
      </div>
    );
  }

  const handleSaveDayStatus = async () => {
    if (!dayStatusModal.day) return;
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await adjustEmployeeDayStatus({
        employeeId,
        dateStr: dayStatusModal.day.dateStr,
        statusType: dayStatusModal.selectedType,
        checkInTime: dayStatusModal.selectedType === "HADIR" ? dayStatusModal.checkInTime : undefined,
        checkOutTime: dayStatusModal.selectedType === "HADIR" ? dayStatusModal.checkOutTime : undefined,
        reason: dayStatusModal.reason.trim() || undefined,
      });
      if (res.success) {
        setDayStatusModal({
          isOpen: false,
          day: null,
          selectedType: "SAKIT",
          checkInTime: "08:00",
          checkOutTime: "17:00",
          reason: "",
        });
        const refreshed = await getEmployeeDetail(employeeId, year, month);
        setData(refreshed);
      } else {
        setStatusError(res.error || "Gagal menyimpan status kehadiran.");
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setStatusLoading(false);
    }
  };

  const handleResetDayStatus = async () => {
    if (!dayStatusModal.day) return;
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await adjustEmployeeDayStatus({
        employeeId,
        dateStr: dayStatusModal.day.dateStr,
        statusType: "RESET",
      });
      if (res.success) {
        setDayStatusModal({
          isOpen: false,
          day: null,
          selectedType: "SAKIT",
          checkInTime: "08:00",
          checkOutTime: "17:00",
          reason: "",
        });
        const refreshed = await getEmployeeDetail(employeeId, year, month);
        setData(refreshed);
      } else {
        setStatusError(res.error || "Gagal mereset status kehadiran.");
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setStatusLoading(false);
    }
  };

  const getStatusBadge = (status: string, flags: string[] = []) => {
    if (flags.includes("SAKIT")) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
          Sakit
        </span>
      );
    }
    if (flags.includes("IZIN")) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
          Izin
        </span>
      );
    }
    if (flags.includes("LIBUR")) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
          Libur
        </span>
      );
    }
    if (flags.includes("MANGKIR")) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
          Mangkir
        </span>
      );
    }
    switch (status) {
      case "PRESENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Tepat Waktu
          </span>
        );
      case "LATE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Terlambat
          </span>
        );
      case "EARLY_LEAVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Pulang Awal
          </span>
        );
      case "LATE_AND_EARLY":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Terlambat & Pulang Awal
          </span>
        );
      case "UPCOMING":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono text-[var(--muted)]">
            -
          </span>
        );
      case "ABSENT":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            Absen
          </span>
        );
      case "INCOMPLETE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
            1 Tap (Perlu Review)
          </span>
        );
      case "HOLIDAY":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300">
            Libur
          </span>
        );
      case "LEAVE":
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
            Cuti Khusus
          </span>
        );
      default:
        return <span>{status}</span>;
    }
  };

  const formatWorkedTime = (minutes: number) => {
    if (minutes <= 0) return "0:00";
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}:${String(m).padStart(2, "0")}`;
  };

  const currentMonthValue = `${year}-${String(month).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      {/* Header with Photo & Quick Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-4">
          <EmployeeAvatar
            employeeId={employee.id}
            name={employee.name}
            photoPath={employee.photoPath}
            photoUpdatedAt={employee.photoUpdatedAt}
            size="xl"
            square
          />
          <div>
            <Link
              href="/employees"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)] mb-1 focus-visible:outline-2"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span>{id.employees.backToList}</span>
            </Link>
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {employee.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] mt-0.5">
              <span className="font-mono font-semibold text-[var(--foreground)]">
                NIK: {employee.employeeNo || employee.pin}
              </span>
              <span>•</span>
              <span className="font-mono">PIN: {employee.pin}</span>
              <span>•</span>
              <span>{employee.departmentName}</span>
              {employee.jobTitle && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-[var(--foreground)]">{employee.jobTitle}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            Ubah Profil & Foto
          </button>
          <Link
            href={`/attendance?search=${employee.pin}`}
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md bg-[var(--brand)] text-white hover:opacity-90 transition-opacity focus-visible:outline-2"
          >
            Lihat Rekaman Kehadiran
          </Link>
        </div>
      </div>

      {/* Profile Overview Card */}
      <section
        aria-label="Profil Karyawan"
        className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)]"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 text-xs">
          <div>
            <div className="text-[var(--muted)] font-medium">Status Pegawai</div>
            <div className="font-semibold text-[var(--foreground)] mt-1">
              {employee.status === "ACTIVE"
                ? "Aktif"
                : employee.status === "PENDING"
                ? "Menunggu ACC"
                : "Nonaktif"}
            </div>
          </div>
          <div>
            <div className="text-[var(--muted)] font-medium">Departemen</div>
            <div className="font-semibold text-[var(--foreground)] mt-1">
              {employee.departmentName}
            </div>
          </div>
          <div>
            <div className="text-[var(--muted)] font-medium">Jabatan / Posisi</div>
            <div className="font-semibold text-[var(--foreground)] mt-1">
              {employee.jobTitle || "-"}
            </div>
          </div>
          <div>
            <div className="text-[var(--muted)] font-medium">Tanggal Bergabung</div>
            <div className="font-semibold text-[var(--foreground)] mt-1 font-mono">
              {employee.joinedAt ? employee.joinedAt.slice(0, 10) : "Belum diatur"}
              {employee.tenureFormatted && (
                <span className="text-[11px] font-sans font-normal text-[var(--muted)] ml-1.5">
                  ({employee.tenureFormatted})
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[var(--muted)] font-medium">Periode Tampilan</div>
            <div className="font-semibold text-[var(--foreground)] mt-1 font-mono">
              Bulan {month}/{year}
            </div>
          </div>
        </div>
      </section>

      {/* Attendance Monthly Summary Card for Payroll Basis */}
      <section
        aria-label="Kesimpulan Kehadiran Bulanan"
        className="p-4 rounded-md border border-[var(--border)] bg-[var(--card-bg)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border)]/70 pb-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              Kesimpulan Kehadiran Bulan {month}/{year}
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Akumulasi kehadiran perorangan sebagai data acuan penggajian (payroll).
            </p>
          </div>
          <Link
            href={`/payroll?employeeId=${employee.id}&year=${year}&month=${month}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--brand)] text-white text-xs font-semibold hover:opacity-90 transition-opacity self-start sm:self-auto"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span>Buka Payroll & Slip Gaji</span>
          </Link>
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
                {data.summary?.workingDays || 0}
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
                {data.summary?.presentDays || 0}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Hari</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                {data.summary?.onTimeDays || 0} Tepat, {data.summary?.lateDays || 0} Telat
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
                {data.summary?.sickDays || 0}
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
                {data.summary?.permissionDays || 0}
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
                {data.summary?.absentDays || 0}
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
                {data.summary?.totalLateMin || 0}
                <span className="text-xs font-sans font-medium text-[var(--muted)] ml-1">Mnt</span>
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-1">
                Kerja: {formatWorkedTime(data.summary?.totalWorkedMin || 0)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Attendance Calendar */}
      <section
        aria-label={id.employees.attendanceCalendar}
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.employees.attendanceCalendar}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Rincian jadwal, ketukan masuk/pulang, dan durasi kerja bulan {month}/{year}.
            </p>
          </div>

          {/* Month Selector with URL preservation */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={isPending}
              aria-label="Bulan sebelumnya"
              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
            >
              ←
            </button>
            <input
              type="month"
              value={currentMonthValue}
              onChange={handleMonthInput}
              disabled={isPending}
              aria-label="Pilih bulan kalender kehadiran"
              className="min-h-[36px] px-3 py-1 text-xs font-mono font-semibold rounded border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] outline-hidden"
            />
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={isPending}
              aria-label="Bulan berikutnya"
              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
            >
              →
            </button>
            <button
              type="button"
              onClick={() => handleMonthChange(2026, 9)}
              disabled={isPending}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded border transition-colors focus-visible:outline-2 ${
                month === 9 && year === 2026
                  ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                  : "border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--border)]"
              }`}
            >
              Sep 2026 (Sampel)
            </button>
          </div>
        </div>

        {isPending ? (
          <div className="py-12 text-center text-xs text-[var(--brand)]">
            Memuat kalender kehadiran...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-3 py-2.5">
                    Tgl
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Hari
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Jadwal / Shift
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-mono">
                    Masuk
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-mono">
                    Keluar
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Terlambat
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Kurang Jam
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-mono">
                    Jam Kerja Real
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-center">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.calendarDays.map((d) => (
                  <tr
                    key={d.dateStr}
                    className={`hover:bg-[var(--border)]/30 transition-colors ${
                      d.dayName === "SAB" || d.dayName === "MIN"
                        ? "bg-slate-50/50 dark:bg-slate-900/30"
                        : ""
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono font-medium text-[var(--foreground)]">
                      {String(d.day).padStart(2, "0")}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-[var(--muted)]">
                      {d.dayName}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--muted)]">
                      <span className="font-mono font-medium text-[var(--foreground)]">
                        {d.scheduleCode}
                      </span>{" "}
                      ({d.shiftName})
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--foreground)]">
                      {d.firstIn || "-"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--foreground)]">
                      {d.lastOut || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                      {d.lateMin > 0 ? `${d.lateMin} mnt` : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                      {d.earlyLeaveMin > 0 ? `${d.earlyLeaveMin} mnt` : "-"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-[var(--foreground)]">
                      {formatWorkedTime(d.workedMin)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setStatusError(null);
                          setDayStatusModal({
                            isOpen: true,
                            day: d,
                            selectedType: d.flags.includes("SAKIT")
                              ? "SAKIT"
                              : d.flags.includes("IZIN")
                              ? "IZIN"
                              : d.flags.includes("LIBUR") || d.status === "HOLIDAY"
                              ? "LIBUR"
                              : d.status === "INCOMPLETE" || d.firstIn
                              ? "HADIR"
                              : "SAKIT",
                            checkInTime: d.firstIn ? d.firstIn.replace(".", ":") : "08:00",
                            checkOutTime: d.lastOut ? d.lastOut.replace(".", ":") : "17:00",
                            reason: "",
                          });
                        }}
                        title={`Ubah status tanggal ${String(d.day).padStart(2, "0")}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded hover:bg-[var(--border)] transition-colors focus-visible:outline-2 cursor-pointer"
                      >
                        {getStatusBadge(d.status, d.flags)}
                        <svg className="w-3 h-3 text-[var(--muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Adjustments Audit History */}
      <section
        aria-label={id.employees.adjustmentsHistory}
        className="rounded-md border border-[var(--border)] bg-[var(--card-bg)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {id.employees.adjustmentsHistory}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Catatan perubahan manual dengan alasan operasional wajib dan audit log.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--muted)]">
            {data.adjustments.length} catatan
          </span>
        </div>

        {data.adjustments.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[var(--muted)]">
            {id.employees.noAdjustments}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--card-bg)] text-[var(--muted)] font-medium">
                  <th scope="col" className="px-4 py-3">
                    Tanggal Kehadiran
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Bidang
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Nilai Baru
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Alasan Perubahan
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Oleh
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Waktu Penyesuaian
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.adjustments.map((adj) => (
                  <tr key={adj.id} className="hover:bg-[var(--border)]/30 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-[var(--foreground)]">
                      {adj.dateStr}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--foreground)]">
                      {adj.field}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-700 dark:text-emerald-400">
                      {adj.newValue}
                    </td>
                    <td className="px-4 py-3 text-[var(--foreground)] font-medium max-w-xs">
                      {adj.reason}
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">{adj.createdByName}</td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--muted)]">
                      {adj.createdAt.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Penyesuaian Status Kehadiran (Sakit / Izin / Mangkir) */}
      {dayStatusModal.isOpen && dayStatusModal.day && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="day-status-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm p-5 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <div>
                <h3 id="day-status-title" className="text-sm font-bold text-[var(--foreground)]">
                  Ubah Status Kehadiran
                </h3>
                <p className="text-[var(--muted)] mt-0.5">
                  Tanggal {String(dayStatusModal.day.day).padStart(2, "0")}/{String(month).padStart(2, "0")}/{year} ({dayStatusModal.day.dayName})
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDayStatusModal({
                    isOpen: false,
                    day: null,
                    selectedType: "SAKIT",
                    checkInTime: "08:00",
                    checkOutTime: "17:00",
                    reason: "",
                  })
                }
                className="p-1 rounded text-[var(--muted)] hover:text-[var(--foreground)] transition-colors focus-visible:outline-2"
                aria-label="Tutup dialog"
              >
                ✕
              </button>
            </div>

            {statusError && (
              <div
                role="alert"
                className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 text-xs font-medium"
              >
                {statusError}
              </div>
            )}

            <div className="space-y-2">
              <label className="block font-semibold text-[var(--foreground)]">
                Pilih Kategori Kehadiran:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDayStatusModal((prev) => ({ ...prev, selectedType: "HADIR" }))}
                  className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                    dayStatusModal.selectedType === "HADIR"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 ring-2 ring-emerald-500"
                      : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                  }`}
                >
                  <div className="text-base mb-0.5">✅</div>
                  Lengkapi Tap (Hadir)
                </button>
                <button
                  type="button"
                  onClick={() => setDayStatusModal((prev) => ({ ...prev, selectedType: "SAKIT" }))}
                  className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                    dayStatusModal.selectedType === "SAKIT"
                      ? "border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200 ring-2 ring-purple-500"
                      : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                  }`}
                >
                  <div className="text-base mb-0.5">🩺</div>
                  Sakit
                </button>
                <button
                  type="button"
                  onClick={() => setDayStatusModal((prev) => ({ ...prev, selectedType: "IZIN" }))}
                  className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                    dayStatusModal.selectedType === "IZIN"
                      ? "border-sky-600 bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200 ring-2 ring-sky-500"
                      : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                  }`}
                >
                  <div className="text-base mb-0.5">📝</div>
                  Izin
                </button>
                <button
                  type="button"
                  onClick={() => setDayStatusModal((prev) => ({ ...prev, selectedType: "LIBUR" }))}
                  className={`p-2.5 rounded-md border text-center font-semibold transition-all ${
                    dayStatusModal.selectedType === "LIBUR"
                      ? "border-slate-600 bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 ring-2 ring-slate-500"
                      : "border-[var(--border)] hover:bg-[var(--border)]/40 text-[var(--foreground)]"
                  }`}
                >
                  <div className="text-base mb-0.5">🗓️</div>
                  Libur
                </button>
              </div>
            </div>

            {dayStatusModal.selectedType === "HADIR" && (
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-md border border-[var(--border)] bg-[var(--background)]">
                <div>
                  <label htmlFor="manual-checkin" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jam Masuk (WIB)
                  </label>
                  <input
                    id="manual-checkin"
                    type="time"
                    value={dayStatusModal.checkInTime}
                    onChange={(e) =>
                      setDayStatusModal((prev) => ({ ...prev, checkInTime: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
                <div>
                  <label htmlFor="manual-checkout" className="block font-semibold text-[var(--foreground)] mb-1">
                    Jam Keluar (WIB)
                  </label>
                  <input
                    id="manual-checkout"
                    type="time"
                    value={dayStatusModal.checkOutTime}
                    onChange={(e) =>
                      setDayStatusModal((prev) => ({ ...prev, checkOutTime: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] outline-hidden"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="day-reason" className="block font-semibold text-[var(--foreground)] mb-1">
                Keterangan / Alasan (Opsional):
              </label>
              <input
                id="day-reason"
                type="text"
                value={dayStatusModal.reason}
                onChange={(e) => setDayStatusModal((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder={
                  dayStatusModal.selectedType === "HADIR"
                    ? "Misal: Lupa tap pulang, konfirmasi ke HR..."
                    : "Misal: Surat dokter, urusan keluarga, libur shift sales..."
                }
                className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)] outline-hidden focus:border-[var(--brand)]"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={handleResetDayStatus}
                disabled={statusLoading}
                className="text-xs text-[var(--muted)] hover:text-rose-600 underline font-medium cursor-pointer"
              >
                Reset ke Data Mesin
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDayStatusModal({
                      isOpen: false,
                      day: null,
                      selectedType: "SAKIT",
                      checkInTime: "08:00",
                      checkOutTime: "17:00",
                      reason: "",
                    })
                  }
                  disabled={statusLoading}
                  className="px-3 py-1.5 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveDayStatus}
                  disabled={statusLoading}
                  className="px-4 py-1.5 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  {statusLoading ? "Menyimpan..." : "Simpan Status"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile & Photo Modal */}
      {isEditOpen && (
        <EmployeeEditModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSuccess={() => handleMonthChange(year, month)}
          employee={{
            id: employee.id,
            pin: employee.pin,
            employeeNo: employee.employeeNo,
            photoPath: employee.photoPath,
            photoUpdatedAt: employee.photoUpdatedAt,
            name: employee.name,
            jobTitle: employee.jobTitle,
            bankAccount: employee.bankAccount,
            departmentId: employee.departmentId || null,
            departmentName: employee.departmentName,
            status: employee.status,
            isAttendanceExempt: employee.isAttendanceExempt,
            joinedAt: employee.joinedAt,
          }}
          departments={[
            { id: employee.departmentId || "dept_1", name: employee.departmentName },
          ]}
        />
      )}
    </div>
  );
}

export function EmployeeDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 bg-[var(--border)] rounded-md" />
          <div>
            <div className="h-4 w-28 bg-[var(--border)] rounded mb-1" />
            <div className="h-6 w-48 bg-[var(--border)] rounded" />
            <div className="h-4 w-64 bg-[var(--border)] rounded mt-1.5" />
          </div>
        </div>
        <div className="h-10 w-40 bg-[var(--border)] rounded" />
      </div>

      <div className="h-20 bg-[var(--border)] rounded-md" />
      <div className="h-96 bg-[var(--border)] rounded-md" />
      <div className="h-40 bg-[var(--border)] rounded-md" />
    </div>
  );
}
