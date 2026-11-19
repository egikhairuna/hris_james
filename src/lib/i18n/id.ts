// Indonesian Localization Dictionary for Absensi
// Governing Rule: R-02 (no em dashes in UI copy)

export const id = {
  app: {
    title: "Absensi",
    description: "Sistem Manajemen Kehadiran Real-time",
    wordmarkPlaceholder: "[ABSENSI]",
  },
  nav: {
    liveBoard: "Papan Utama",
    dailyStats: "Statistik Harian",
    employees: "Karyawan",
    pendingApproval: "Menunggu ACC",
    schedules: "Jadwal & Shift",
    attendanceRecords: "Data Kehadiran",
    reports: "Laporan & Ekspor",
    devices: "Perangkat",
    settings: "Pengaturan",
  },
  roles: {
    ADMIN: "Administrator",
    HR: "HR & Operasional",
    VIEWER: "Pengamat",
  },
  attendance: {
    masuk: "Masuk",
    keluar: "Keluar",
    terlambat: "Terlambat",
    pulangAwal: "Pulang Awal",
    absen: "Absen",
    lembur: "Lembur",
    libur: "Libur",
    cuti: "Cuti",
    izin: "Izin",
    sakit: "Sakit",
    tepatWaktu: "Tepat Waktu",
    sudahMasuk: "Sudah Masuk",
    belumMasuk: "Belum Masuk",
    sudahPulang: "Sudah Pulang",
    belumTerjadwal: "Belum Terjadwal",
    departemen: "Departemen",
    durasiMenit: "Menit",
    kali: "Kali",
  },
  device: {
    online: "Online",
    offline: "Offline",
    reconnecting: "Menghubungkan ulang",
    pendingApproval: "Menunggu ACC",
    clockDriftWarning: "Peringatan selisih waktu perangkat",
  },
  states: {
    empty: "Belum ada rekaman data untuk periode ini.",
    loading: "Memuat data...",
    error: "Terjadi kesalahan saat memproses data.",
    comingSoon: "Segera hadir",
  },
  actions: {
    approve: "Setujui",
    reject: "Tolak",
    merge: "Gabungkan",
    export: "Ekspor Laporan",
    save: "Simpan",
    cancel: "Batal",
    search: "Cari...",
    filter: "Saring",
    toggleTheme: "Ganti Tema",
  },
} as const;

export type TranslationDictionary = typeof id;
