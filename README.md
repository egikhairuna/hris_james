# Absensi: Sistem Manajemen Kehadiran Real-time

Aplikasi web presensi dan manajemen kehadiran real-time berbasis Next.js 16 dan PostgreSQL, dirancang khusus untuk integrasi protokol ADMS (Automatic Data Master Server) perangkat ZKTeco.

---

## 1. Arsitektur & Teknologi

- **Framework:** Next.js 16 (App Router, Partial Prerendering, Server Actions, Route Handlers)
- **UI & State:** React 19, Tailwind CSS 4, Server-Sent Events (SSE)
- **Database & ORM:** PostgreSQL 16, Prisma 7 dengan native driver adapter
- **Autentikasi & Keamanan:** Better Auth, hash kata sandi Argon2id (@node-rs/argon2)
- **Observabilitas:** Structured logging dengan Pino, endpoint diagnostik `/api/health`
- **Mesin Ekspor:** Dual engine XLSX (ExcelJS) dan XLS format biner BIFF8 (SheetJS)
- **Proteksi Privasi:** Kepatuhan UU No. 27/2022 tentang Perlindungan Data Pribadi (UU PDP). Template biometrik (sidik jari, wajah, foto) diakui dengan kode status OK namun segera dibuang tanpa disimpan ke basis data.

---

## 2. Kebutuhan Jaringan & Port Firewall

### DNS Records
| Record | Tipe | Tujuan | Fungsi |
|---|---|---|---|
| `absensi.perusahaan.co.id` | A / CNAME | IP Publik Server | Akses antarmuka web pengguna |
| `adms.perusahaan.co.id` | A / CNAME | IP Publik Server | Endpoint push protocol terminal ADMS |

### Konfigurasi Port Firewall
| Port | Protokol | Sumber | Keterangan |
|---|---|---|---|
| **80** | TCP / HTTP | Publik / Mesin ADMS | Wajib terbuka untuk koneksi push protokol ZKTeco |
| **443** | TCP / HTTPS | Publik / Browser | Akses antarmuka web aplikasi dengan enkripsi TLS |
| **3000** | TCP / HTTP | Internal (Docker) | Port internal container aplikasi Next.js |
| **5432** | TCP | Internal (Docker) | Port internal PostgreSQL (jangan dibuka ke publik) |

---

## 3. Konfigurasi Mesin Fingerprint (ZKTeco ADMS)

Untuk menghubungkan terminal absensi fisik ZKTeco ke sistem:

1. Masuk ke menu terminal: Tekan tombol **M/OK** (masukkan kredensial admin mesin).
2. Navigasi ke menu: **Komunikasi** -> **Pengaturan Server Cloud** (atau **ADMS / Web Server Settings**).
3. Atur parameter berikut:
   - **Aktifkan Server Cloud / ADMS:** `Ya`
   - **Alamat Server (Server Address):** Masukkan IP publik atau domain server (misal: `adms.perusahaan.co.id`).
   - **Port Server (Server Port):** `80` (atau port HTTP proxy yang ditentukan).
   - **Aktifkan Proxy Server:** `Tidak` (kecuali jaringan lokal menggunakan HTTP proxy).
4. Simpan pengaturan dan restart terminal jika diminta.
5. Perangkat akan segera mengirim sinyal inisialisasi ke `/iclock/cdata`. Buka halaman web **Perangkat** (`/devices`) untuk menyetujui perangkat baru yang masuk daftar antrean `PENDING`.

---

## 4. Pengujian dengan Simulator Perangkat

Sistem menyediakan script simulator untuk menguji alur komunikasi ADMS tanpa memerlukan mesin fisik:

```bash
# Menjalankan simulator pengiriman ketukan presensi
npx tsx scripts/simulate-device.ts
```

Simulator akan mensimulasikan protokol handshake ADMS, registrasi serial number, dan pengiriman ketukan ke endpoint `/iclock/cdata`.

---

## 5. Menjalankan Aplikasi Secara Lokal

### Kebutuhan Sistem
- Node.js versi 22 atau lebih baru
- PostgreSQL versi 16
- Git

### Langkah Instalasi
```bash
# 1. Kloning repository
git clone <url-repository>
cd hris_james

# 2. Pasang dependensi
npm install

# 3. Konfigurasi variabel lingkungan
cp .env.example .env
# Sesuaikan DATABASE_URL dan BETTER_AUTH_SECRET pada .env

# 4. Jalankan migrasi basis data
npx prisma migrate deploy

# 5. Jalankan server pengembangan
npm run dev
```

Buka peramban di `http://localhost:3000`.

---

## 6. Deployment Produksi (Docker Compose)

Deploy menggunakan container Docker multi-stage non-root dengan reverse proxy Caddy:

```bash
# Jalankan seluruh stack (PostgreSQL, App, Caddy, dan Backup)
docker compose up -d --build

# Periksa status container
docker compose ps

# Periksa log aplikasi
docker compose logs -f app
```

### Variabel Lingkungan Utama (.env)
```env
DATABASE_URL=postgresql://absensi_user:absensi_password@postgres:5432/absensi_db?schema=public
BETTER_AUTH_SECRET=rahasia-autentikasi-minimal-32-karakter
BETTER_AUTH_URL=https://absensi.perusahaan.co.id
NEXT_PUBLIC_APP_URL=https://absensi.perusahaan.co.id
DOMAIN=absensi.perusahaan.co.id
```

---

## 7. Prosedur Cadangan & Pemulihan (Disaster Recovery)

### Cadangan Otomatis
Layanan `absensi-backup` menjalankan cron job setiap malam pada pukul 02:00 WIB, membuat cadangan terkompresi `.sql.gz` di volume `absensi_backups`, dan otomatis menghapus arsip yang lebih lama dari 30 hari.

### Membuat Cadangan Manual
```bash
# Menjalankan script backup manual di dalam container postgres
docker compose exec postgres sh -c "/backup.sh"
```

### Memulihkan Data (Restore)
```bash
# 1. Salin arsip backup ke container
docker compose cp /path/ke/absensi_2026-11-20_020000.sql.gz absensi-postgres:/tmp/backup.sql.gz

# 2. Jalankan perintah restore
docker compose exec postgres sh -c "/scripts/restore.sh /tmp/backup.sql.gz"
```

---

## 7. Panduan Deploy Produksi (VPS dengan Nginx `reverse_proxy` & `proxy_net`)

### A. Persiapan DNS & Firewall
1. Tambahkan 2 DNS **A Record** (DNS Only, tanpa Cloudflare proxy untuk ADMS) ke IP VPS:
   - `hris.jamesboogie.com` -> IP VPS (HTTPS penuh untuk browser HR/Admin)
   - `adms.jamesboogie.com` -> IP VPS (HTTP port 80 khusus mesin fingerprint, tanpa redirect HTTPS)
2. Pastikan firewall VPS hanya membuka port **80**, **443**, dan SSH. Port `3000` dan `5432` tidak pernah dipublish ke publik.

### B. First Deploy di VPS (`/srv/hris`)
```bash
# 1. Clone repo ke /srv/hris
cd /srv
git clone <url-repo-github> hris
cd /srv/hris

# 2. Buat .env produksi dari .env.example dan isi secret acak
cp .env.example .env
openssl rand -base64 32   # pakai untuk POSTGRES_PASSWORD
openssl rand -base64 48   # pakai untuk BETTER_AUTH_SECRET
openssl rand -base64 32   # pakai untuk BACKUP_ENCRYPTION_PASSPHRASE
nano .env

# 3. Build & jalankan stack (migrate berjalan otomatis sebelum app start)
docker compose up -d --build
docker compose ps

# 4. Buat akun ADMIN pertama lewat CLI (tanpa kredensial default)
docker compose run --rm migrate sh -c "ADMIN_EMAIL=admin@jamesboogie.com ADMIN_PASSWORD='GantiPasswordKuatMin12!' npm run create-admin"
```

### C. Pasang Konfigurasi Nginx di `/srv/reverse-proxy`
1. Salin `deploy/nginx/hris.jamesboogie.com.conf` ke folder config `/srv/reverse-proxy`.
2. Terbitkan sertifikat SSL Let's Encrypt untuk `hris.jamesboogie.com` (sesuai alur Certbot yang sudah dipakai di VPS).
3. Uji dan reload Nginx:
```bash
docker exec reverse_proxy nginx -t && docker exec reverse_proxy nginx -s reload
```

### D. Update, Rollback, & Restore Drill
- **Update:** `git pull origin master && docker compose up -d --build` (migrasi berjalan otomatis sebelum container `app` baru naik).
- **Rollback:** `git checkout <commit-sebelumnya> && docker compose up -d --build`.
- **Backup Off-site:** Salin isi volume `absensi_backups` (`*.enc`) ke penyimpanan luar VPS (misal `rclone copy` ke Google Drive / S3) dan simpan `BACKUP_ENCRYPTION_PASSPHRASE` di luar server.
- **Restore Drill Bulanan:**
```bash
docker compose exec backup sh /scripts/restore-drill.sh
```
