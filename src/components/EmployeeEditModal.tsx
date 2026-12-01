"use client";

// Accessible Employee Profile and Photo Editor Modal Dialog
// Restricted to ADMIN / HR roles.
// Focus trap, Escape-to-close, focus return, and square photo crop/preview (R-32).
// Governing Rule: R-02 (no em dashes)

import { useState, useRef, useEffect } from "react";
import { EmployeeStatus } from "@prisma/client";
import { updateEmployeeProfile, UpdateEmployeeInput } from "@/app/employees/actions";
import { EmployeeAvatar } from "./EmployeeAvatar";

interface EmployeeEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  employee: {
    id: string;
    pin: string;
    employeeNo: string | null;
    photoPath: string | null;
    photoUpdatedAt: string | null;
    name: string;
    jobTitle?: string | null;
    bankAccount?: string | null;
    departmentId: string | null;
    departmentName: string;
    status: EmployeeStatus;
    isAttendanceExempt?: boolean;
    joinedAt: string | null;
  };
  departments: { id: string; name: string }[];
}

export function EmployeeEditModal({
  isOpen,
  onClose,
  onSuccess,
  employee,
  departments,
}: EmployeeEditModalProps) {
  const [name, setName] = useState(employee.name);
  const [jobTitle, setJobTitle] = useState(employee.jobTitle || "");
  const [bankAccount, setBankAccount] = useState(employee.bankAccount || "");
  const [employeeNo, setEmployeeNo] = useState(employee.employeeNo || employee.pin);
  const [departmentId, setDepartmentId] = useState(
    employee.departmentId || (departments[0]?.id || "")
  );
  const [status, setStatus] = useState<EmployeeStatus>(employee.status);
  const [isAttendanceExempt, setIsAttendanceExempt] = useState<boolean>(
    Boolean(employee.isAttendanceExempt)
  );
  const [joinedAt, setJoinedAt] = useState(
    employee.joinedAt ? employee.joinedAt.slice(0, 10) : new Date().toISOString().slice(0, 10)
  );

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Save active trigger and capture focus
  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement as HTMLElement;
      // Focus modal container
      setTimeout(() => {
        const firstInput = modalRef.current?.querySelector("input") as HTMLElement | null;
        firstInput?.focus();
      }, 50);
    } else {
      triggerRef.current?.focus();
    }
  }, [isOpen]);

  // Focus trap & Escape listener
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = modalRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const firstElement = focusables[0];
        const lastElement = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError("Ukuran foto maksimal 10 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Optimize image on client-side to 4:5 ratio (max 800x1000) for instant Server Action upload
        const maxW = 800;
        const maxH = 1000;
        let targetW = img.width;
        let targetH = img.height;

        if (targetW > maxW || targetH > maxH) {
          const ratio = Math.min(maxW / targetW, maxH / targetH);
          targetW = Math.round(targetW * ratio);
          targetH = Math.round(targetH * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.88);
          setPhotoPreview(compressedDataUrl);
          setPhotoBase64(compressedDataUrl);
          setRemovePhoto(false);
          setError(null);
        } else {
          const rawResult = reader.result as string;
          setPhotoPreview(rawResult);
          setPhotoBase64(rawResult);
          setRemovePhoto(false);
          setError(null);
        }
      };
      img.onerror = () => {
        setError("File gambar tidak dapat dimuat.");
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = () => {
      setError("Gagal membaca file foto.");
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhotoClick = () => {
    setRemovePhoto(true);
    setPhotoPreview(null);
    setPhotoBase64(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama karyawan wajib diisi.");
      return;
    }
    if (!employeeNo.trim()) {
      setError("Nomor Induk wajib diisi.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: UpdateEmployeeInput = {
        id: employee.id,
        name: name.trim(),
        jobTitle: jobTitle.trim() || null,
        bankAccount: bankAccount.trim() || null,
        employeeNo: employeeNo.trim(),
        departmentId,
        joinedAt,
        status,
        isAttendanceExempt,
        photoBase64: removePhoto ? null : photoBase64,
        removePhoto,
      };

      const res = await updateEmployeeProfile(payload);
      if (!res.success) {
        setError(res.error || "Gagal memperbarui profil karyawan.");
        setLoading(false);
        return;
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan data.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
    >
      <div
        ref={modalRef}
        className="w-full max-w-lg p-6 bg-[var(--card-bg)] border border-[var(--border)] rounded-lg shadow-xl space-y-5 my-8 text-xs"
      >
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div>
            <h2 id="modal-title" className="text-base font-bold text-[var(--foreground)]">
              Ubah Data Karyawan
            </h2>
            <p className="text-[var(--muted)] mt-0.5">
              Kelola informasi profil, status kerja, dan foto resmi karyawan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-900 dark:text-rose-200 text-xs font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Photo Section */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-[var(--border)]">
            <div className="relative">
              {photoPreview ? (
                <div className="w-20 h-[100px] rounded-md overflow-hidden border border-[var(--border)] bg-slate-200 dark:bg-slate-800 shadow-xs">
                  <img
                    src={photoPreview}
                    alt="Preview foto baru"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : removePhoto ? (
                <div className="w-20 h-[100px] rounded-md border border-dashed border-[var(--border)] flex items-center justify-center text-[var(--muted)] text-[11px] text-center p-1">
                  Foto Dihapus
                </div>
              ) : (
                <EmployeeAvatar
                  employeeId={employee.id}
                  name={employee.name}
                  photoPath={employee.photoPath}
                  photoUpdatedAt={employee.photoUpdatedAt}
                  size="xl"
                  square
                />
              )}
            </div>

            <div className="space-y-2 flex-1 text-center sm:text-left">
              <div className="font-medium text-[var(--foreground)]">Foto Karyawan</div>
              <p className="text-[11px] text-[var(--muted)]">
                Format JPG, PNG, atau WebP. Maksimal 10 MB. Rasio pas foto 4:5.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  onChange={handleFileChange}
                  className="hidden"
                  id="photo-upload-input"
                />
                <label
                  htmlFor="photo-upload-input"
                  className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--card-bg)] hover:bg-[var(--border)] text-[var(--foreground)] font-semibold cursor-pointer transition-colors focus-within:outline-2"
                >
                  Pilih Foto
                </label>
                {(employee.photoPath || photoPreview) && !removePhoto && (
                  <button
                    type="button"
                    onClick={handleRemovePhotoClick}
                    className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100 transition-colors focus-visible:outline-2"
                  >
                    Hapus Foto
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-name" className="block font-semibold text-[var(--foreground)] mb-1">
                Nama Lengkap <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="edit-nik" className="block font-semibold text-[var(--foreground)] mb-1">
                Nomor Induk (NIK) <span className="text-rose-600">*</span>
              </label>
              <input
                id="edit-nik"
                type="text"
                required
                value={employeeNo}
                onChange={(e) => setEmployeeNo(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-dept" className="block font-semibold text-[var(--foreground)] mb-1">
                Departemen
              </label>
              <select
                id="edit-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-job-title" className="block font-semibold text-[var(--foreground)] mb-1">
                Jabatan / Posisi
              </label>
              <input
                id="edit-job-title"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Misal: Head QC, Staff, Graphic Designer"
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-joined" className="block font-semibold text-[var(--foreground)] mb-1">
                Tanggal Bergabung
              </label>
              <input
                id="edit-joined"
                type="date"
                value={joinedAt}
                onChange={(e) => setJoinedAt(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="edit-bank-account" className="block font-semibold text-[var(--foreground)] mb-1">
                Bank & No. Rekening (Slip Gaji)
              </label>
              <input
                id="edit-bank-account"
                type="text"
                value={bankAccount}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="Contoh: BCA 1370366906"
                className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] font-mono focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-status" className="block font-semibold text-[var(--foreground)] mb-1">
              Status Karyawan
            </label>
            <select
              id="edit-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
              className="w-full min-h-[40px] px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--card-bg)] text-[var(--foreground)] focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] outline-hidden"
            >
              <option value="ACTIVE">Aktif</option>
              <option value="PENDING">Menunggu ACC</option>
              <option value="INACTIVE">Nonaktif (Menandai Tanggal Keluar)</option>
            </select>
            <p className="text-[11px] text-[var(--muted)] mt-1">
              {status === "INACTIVE"
                ? "Menonaktifkan karyawan akan otomatis mencatat tanggal keluar (leftAt) saat ini."
                : "Karyawan aktif berhak atas penghitungan presensi harian otomatis."}
            </p>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-md border border-[var(--border)] bg-[var(--background)] cursor-pointer">
            <input
              type="checkbox"
              checked={isAttendanceExempt}
              onChange={(e) => setIsAttendanceExempt(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-[var(--border)] accent-[var(--brand)] shrink-0"
            />
            <div>
              <span className="font-semibold text-[var(--foreground)] block">
                Bebas Absensi (Founder / Manajemen)
              </span>
              <span className="text-[11px] text-[var(--muted)] block mt-0.5">
                Tidak diwajibkan tap fingerprint, tidak dihitung absen/mangkir di dashboard maupun payroll, dan tetap masuk daftar slip gaji.
              </span>
            </div>
          </label>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="min-h-[44px] px-4 py-2 rounded-md border border-[var(--border)] text-[var(--foreground)] font-semibold hover:bg-[var(--border)] transition-colors focus-visible:outline-2"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] px-5 py-2 rounded-md bg-[var(--brand)] text-white font-semibold hover:opacity-90 transition-opacity focus-visible:outline-2 disabled:opacity-50"
            >
              {loading ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
