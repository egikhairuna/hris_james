# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** P5 (Production Hardening: Go-Live Verification)
* **Status:** COMPLETED (Gate delivery-gate-P5.md PASS; All Production Hardening Milestones P0 - P5 Complete, Ready for GitHub Push & VPS Deploy)

---

## Done Items
0. **Milestone P5 Execution (Production Hardening: Go-Live Verification):**
   - **Live Docker Stack Verification:** Executed full isolated production stack (`postgres`, `migrate`, `app`, `backup`) verifying fresh DB migrations, `HEALTHCHECK` healthy status, zero public host ports (`5432`/`3000`), `create-admin` CLI inside `migrate` container, minimal `/api/health`, full security headers + HSTS, ADMS handshake & ATTLOG (`200 OK` without redirect), direct `/api/auth/sign-in/email` lockout (`401 x5 -> 429`), and AES-256-CBC encrypted backup + restore drill (`RESTORE DRILL PASS`).
   - **Caught & Fixed in P5:** Added `scripts/create-admin.ts` and generated Prisma client to `Dockerfile` `migrator` stage so `docker compose run --rm migrate sh -c "npm run create-admin"` works out of the box on VPS.
   - **Deliverables:** `docs/go-live-checklist.md` and `docs/delivery-gate-P5.md` PASS.
0. **Milestone P4 Execution (Production Hardening: Code Quality Gates, CI, and Dependabot):**
   - **ESLint Cleanliness:** Reduced ESLint errors from 81 to 0 with real TypeScript types and React 19 hook patterns (zero `eslint-disable`).
   - **CI & Dependabot:** Added `.github/workflows/ci.yml` (Postgres 16 service container, migrate, lint, tsc, full test suite, build, informational audit) and `.github/dependabot.yml`.
   - **Public Assets:** Removed unused Next.js starter SVGs from `public/`.
   - **Verification:** `npm run lint` (0 errors), `npx tsc --noEmit` (0 errors), `npm test` (24/24 files, 128/128 tests passed). Documented in `docs/delivery-gate-P4.md`.
0. **Milestone P3 Execution (Production Hardening: Deployment, Docker, Nginx `proxy_net`, Backups):**
   - **Docker & `.dockerignore`:** Added `.dockerignore` (build context reduced from ~1 GB to 907 KB), added `migrator` stage, pre-created `/data/uploads` owned by `nextjs:nodejs` (verified writable inside container), and added `HEALTHCHECK`.
   - **Compose & Reverse Proxy:** Hardened `docker-compose.yml` (no public 5432/3000 ports, required secrets, `migrate` dependency, `hris_internal_net` + external `proxy_net`, log rotation, resource limits, `no-new-privileges`). Added `deploy/nginx/hris.jamesboogie.com.conf` and updated `Caddyfile` splitting HTTP `adms.jamesboogie.com` (`/iclock/*`) from HTTPS `hris.jamesboogie.com`.
   - **Env, Deps, Backups, Docs:** Rejected placeholder secrets and localhost URLs in production (`src/lib/env.ts`, `src/lib/db.ts`), pinned `sharp@0.35.5` and `xlsx@0.20.3`, upgraded `scripts/backup.sh` & `restore.sh` to OpenSSL AES-256-CBC PBKDF2 encryption, added `scripts/restore-drill.sh`, and documented VPS deploy runbook in `README.md`.
   - **Gate Doc:** `docs/delivery-gate-P3.md` PASS.
0. **Milestone P2 Execution (Production Hardening: ADMS Endpoint Hardening & SSE Broker):**
   - **HTTP Guards (`src/server/adms/http-guard.ts`):** Added per-IP (120/min) & per-SN (60/min) rate limits, streaming 1 MB body cap (HTTP 413 before buffering), SN format validation (HTTP 400), sensitive header stripping, and `TRUSTED_PROXY`-gated last-hop `x-forwarded-for` extraction across `/iclock/cdata`, `/iclock/getrequest`, and `/iclock/devicecmd`.
   - **Capture Caps & Pruning (`src/server/adms/capture.ts`):** Capped `PENDING` devices at 20, capped raw logs at 120/device/hour, stopped storing empty `getrequest` polls, and scheduled daily advisory-locked pruning (`ADMS_RAW_RETENTION_DAYS`, default 14).
   - **Commands & SSE (`command.ts`, `events.ts`):** Switched to numeric command IDs, removed unverified "official" claim, moved SSE broker onto `globalThis` singleton, and verified live TAP delivery to `/api/live/stream`.
   - **Tests & Gate:** Added `tests/p2-adms-hardening.test.ts` (19/19 passed across P2 + ADMS + antislop) and `docs/delivery-gate-P2.md`.
0. **Milestone P1 Execution (Production Hardening: Security, Access Control, and Secrets):**
   - **Payroll & Least-Privilege RBAC:** Restricted `getPayrollData()` and `/payroll` to `ADMIN` + `HR`, hid `/payroll` nav from `VIEWER`, removed unused `sendPayslipEmail()`, stripped `bankAccount` for `VIEWER` in employee queries, restricted `getRawRequests()` and `getIngestErrors()` to `ADMIN`, and guarded `getPendingDeviceBannerStatus()` with `ADMIN`/`HR`. Preserved `PayrollView.tsx` UI and WhatsApp save workflow untouched per user request.
   - **Auth, Setup, and Credentials Hardening:** Removed default credentials from `scripts/create-admin.ts`, enforced 12-char password policy (`src/lib/password-policy.ts`), gated `/setup` behind `SETUP_TOKEN` + `pg_advisory_xact_lock` + 404 once initialized, disabled Better Auth `cookieCache`, hardened cookie flags & argon2id params, and enforced server-side per-IP + per-email lockout (HTTP 429) on `/api/auth/sign-in/email`.
   - **Proxy, Instrumentation, Headers, Health:** Tightened `src/proxy.ts` static bypass, restricted `src/instrumentation.ts` to dev-only benign aborts, added CSP & security headers in `next.config.ts`, and minimized public `/api/health` to `{ status: "ok" }`.
   - **Docs & Tests:** Authored `docs/authz-matrix.md`, `tests/p1-security.test.ts`, and `docs/delivery-gate-P1.md` (25/25 security tests passed, live headers verified).
0. **Milestone P0 Execution (Production Hardening: Build and Dynamic Auth Guards):**
   - **Dynamic Bailout Preservation:** Added `unstable_rethrow(err)` in `src/lib/auth-guard.ts` (`getCurrentSession`) and `src/app/setup/page.tsx` so Next.js internal dynamic-usage and redirect signals are never swallowed.
   - **Explicit Dynamic Protected Routes:** Added `export const dynamic = "force-dynamic"`, `await connection()`, and `await requirePageSession()` across all 11 protected pages (`/`, `/attendance`, `/devices`, `/employees`, `/employees/[id]`, `/employees/pending`, `/payroll`, `/reports`, `/schedules`, `/settings`, `/statistics`), plus `force-dynamic` on `/login` and `/setup`.
   - **Real Build Evidence:** `npm run build` (`next build --webpack`) exited 0 across all 22 routes (21 dynamic + `/_not-found`); `docker build -t absensi-p0-verify .` exited 0; `tests/auth-guard.test.ts` and `tests/antislop.test.ts` passed 9/9.
   - **Gate Doc:** Documented in `docs/delivery-gate-P0.md`. Updated stale "Cache Components enabled" lines in older gate docs.
1. **Milestone F6 Execution (Fix Pack: Reports & Exports, Excel 100% Fidelity, Preview, Print CSS):**
   - **On-Screen Sheet Preview & Pagination:** Default view set to Daily Attendance ("lapLogAbsen"). Renders HTML table matching Sheet 3 Excel layout with day numbers, day abbreviations, and multi-line formatted timestamps (`d.allPunches.join("\n")`). Built-in pagination controls (10, 20, 50, all) keep large datasets responsive.
   - **Excel Export Fidelity (100% Match):** Generates all 11 sheets in both XLSX and legacy BIFF8 XLS (4 fixed sheets plus 7 employee timesheet card sheets). Automated golden export test validates exact cell-by-cell equivalence against `golden_reference.json` across normal work, real work, late counts, late minutes, early leave counts, early leave minutes, present days, and absent days for all 20 employees.
   - **Batch Queries for Export:** Dataset assembler issues exactly 4 bulk indexed queries (`employee.findMany`, `scheduleAssignment.findMany`, `attendanceDay.findMany`, `punch.findMany`) with zero N+1 database queries.
   - **Print CSS & One-Click PDF:** Added comprehensive `@media print` styling rules hiding navigation, sidebars, buttons, toolbars, and filters. Forces high-contrast black text on white backgrounds, sets clean table cell borders, ensures `thead` repeats across pages, and adds `.print-only` official header. "Cetak / Simpan PDF" buttons on `/reports` and `/attendance` trigger browser printing.
   - **Export Rate Limiting & Session Check:** Export route enforces authentication and role authorization (VIEWER rejected with 403). Rate limiter enforces 5 downloads per minute per user returning HTTP 429 with `Retry-After`. Export operations record immutable `EXPORT_REPORT` entries in `AuditLog`.
   - **Testing & Gates:** 103 tests passing across 20 test files; Next.js production build clean across all 21 routes. Delivery gate documented in `docs/delivery-gate-F6.md`.
2. **Milestone F5 Execution (Fix Pack: Attendance Ledger, Manual Adjustments, Audit Trail):**
   - **Date Range & Presets:** Added date range filtering (`from` / `to`) to `/attendance` defaulting to the current month in WIB (`YYYY-MM-01` to today), with quick preset shortcuts (Hari Ini, 7 Hari Terakhir, Bulan Ini, Bulan Lalu, Sep 2026), and single-day mode (`from === to`). Preserves URL query parameters.
   - **Rich Ledger Rows:** Table displays square thumbnail photos with initials fallback, NIK (`employeeNo`), employee name, date, shift name/code, check-in, check-out, late minutes, early leave minutes, real worked time, and status badges. Rows with adjustments display a "Disesuaikan" badge with hover tooltip detailing past changes.
   - **Raw Punches Inspector Modal:** Built accessible modal per row showing physical ADMS punches: time in WIB, direction (MASUK / KELUAR), device name, device SN, and verification method.
   - **Engine Recomputation & Manual Adjustments (ADMIN/HR):** Added `category` field to `Adjustment` model in Prisma. Allowed modifying check-in, check-out, shift, and status. Enforced minimum 10-character reason and standardized operational categories (Koreksi Lupa Tap, Tugas Luar Kantor, Kesalahan Mesin, Izin Khusus, Lainnya). Synthesizes punches and executes pure `computeAttendanceDay` engine to recalculate `lateMin`, `earlyLeaveMin`, `workedMin`, `absentMin`, and `status`. Persists records to both `Adjustment` and `AuditLog` with real `session.user.id`.
   - **Audit Penyesuaian Tab:** Built accessible tab toggle displaying dedicated audit trail of manual adjustments: timestamp, employee name, field changes, category, full reason, and operator user/role attribution.
   - **Testing & Gates:** 102 tests passing across 20 test files; Next.js production build clean across all 21 routes. Delivery gate documented in `docs/delivery-gate-F5.md`.
2. **Milestone F4 Execution (Fix Pack: Live Board Responsive Polish, Historical Mode, SSE Resilience):**
   - **Responsive Layout:** KPI cards adapt smoothly across viewports (1 column at 375px mobile, 2 at sm, 5 at lg+), eliminating horizontal overflow on small devices. Table is contained in an explicit horizontal scroll element.
   - **Date Picker & Historical Mode:** Added date toolbar with quick presets (Hari Ini, Sep 2026). When viewing past dates, SSE stream is paused, connection badge reflects "Historis (Jeda)", and a prominent banner is rendered with a 1-click button to return to real-time mode.
   - **Real-Time Tap Ledger Polish:** Taps display small square employee photo avatars (with initials fallback), employee name with detail link, quiet NIK, terminal name with SN, direction badge, timestamp, and status chip derived from `AttendanceDay`.
   - **SSE Resilience & 4-State Badge:** Exponential backoff auto-reconnect (1s, 2s, 4s, 8s, 16s, up to 30s) passing `Last-Event-ID` to replay missed events from the 100-event circular replay buffer. Connection status badge renders 4 distinct states: "Terhubung (Real-time)", "Menghubungkan ulang...", "Terputus (Mode Polling)", and "Historis (Jeda)".
   - **Audio / Visual Pulse Notifications:** Visual pulse highlights incoming taps with a gentle emerald fade over 2 seconds. Audio chime toggle button activates browser-native Web Audio API dual-tone chime (880Hz / 1174Hz sine wave, zero external asset dependencies), persisting preference in `localStorage`.
   - **KPI Card Segment Filtering:** Calculates accurate counts from `AttendanceDay` and same-day punch rollups. Clicking any KPI card filters the tap ledger below to that segment with active visual ring and clear button.
   - **Testing & Gates:** 101 tests passing across 20 test files; Next.js production build clean across all 22 routes. Delivery gate documented in `docs/delivery-gate-F4.md`.
2. **Milestone F3 Execution (Fix Pack: Employee Directory Grid & List, Photo Upload & Management):**
   - **View Toggle & URL Synchronization:** Added Grid and List toggle on `/employees` (default Grid), persisting selection in `localStorage` (safeguarded in `try/catch`) and synchronizing with URL search query (`?view=grid|list&q=&dept=&status=&page=`).
   - **Card (Grid) Architecture:** Implemented card grid responsive across viewports (1 column at 375px compact horizontal card, 2 at sm, 3 at lg, 4 to 5 at 2xl). Features square photo area with initials avatar fallback in `DESIGN.md` palette (never stock or AI faces per R-22/R-23), name hierarchy, quiet NIK, department, status badge, formatted tenure (`X thn Y bln`), and real-time attendance chip from `AttendanceDay`. Documented R-14 exception in `docs/design-decisions.md`.
   - **Dense List Table:** Added compact table view inside horizontal scroll container with thumbnail avatar, NIK, name, department, status, tenure, today's chip, and actions.
   - **Explicit UI States:** Built dedicated loading skeletons for both views (`aria-busy="true"`), distinct empty states (zero employees vs zero search results with reset filter button), and error state with retry.
   - **Photo Upload & Processing Pipeline (UU PDP Compliant):** Built `src/lib/photo-storage.ts` validating binary magic bytes (JPEG, PNG, WebP) up to 5 MB. Uses `sharp` to strip EXIF metadata, crop square, and output 512x512 full and 128x128 thumbnail WebP assets to volume `/data/uploads`. Served via authenticated route `/api/employees/[id]/photo` with `ETag` and private caching. Uploads volume included in `scripts/backup.sh` and `restore.sh`.
   - **Employee Edit Dialog:** Built accessible `<EmployeeEditModal />` (focus trap, Escape key handling, focus return) for ADMIN/HR to edit name, NIK, department, join date, status (deactivate sets `leftAt`), and upload/remove photos with audit logging (`EMPLOYEE_UPDATE`, `PHOTO_UPDATE`, `PHOTO_DELETE`).
   - **Employee Detail URL Preservation:** Removed hardcoded 2026/9 default in favor of current month in WIB (`Asia/Jakarta`). Month picker and navigation update and preserve `?m=YYYY-MM` in URL.
   - **Testing & Gates:** 98 tests passing across 19 test files; Next.js production build clean across all 22 routes. Delivery gate documented in `docs/delivery-gate-F3.md`.
2. **Milestone F2 Execution (Fix Pack: Device to ACC Flow End-to-End):**
   - **Reconciliation & Status Rules:** Enforced single device data rule: raw storage only for unknown/PENDING devices; DISABLED devices return 200 OK immediately without storing data. Built `AdmsReconcileService.reconcileDeviceData(deviceId)` which on device approval creates "Menunggu ACC" employees from all distinct PINs in stored punches and raw USERINFO requests, and processes stored punches.
   - **Pending Device Banner:** Added `<PendingDeviceBanner />` to AppShell on all pages displaying pending device count with 1-click "Setujui Sekarang" button for ADMIN.
   - **Transactional Batch Ingest:** Refactored `AdmsIngestService.ingestAttlog` with `prisma.$transaction`, batch `createMany` with `skipDuplicates`, 60-second database-level dedup window, pure engine attendance recomputation for active employees, and deferred SSE `TAP` broadcasting post-commit.
   - **Pure Engine Backfill:** Refactored `backfillEmployeeAttendance` to invoke `ScheduleService.recomputeEmployeeDays` with `computeAttendanceDay` (shift, schedule, holidays, adjustments). Added `tests/device-acc-flow.test.ts` verifying approval of 30-day fixture punches yields exact golden reference results (PIN 22090011).
   - **ACC & Bulk Approve Modals:** Single approval requires unique Nomor Induk (NIK) and join date. Implemented `<BulkApproveModal />` with inline-editable table collecting specific NIK and join date per employee.
   - **Optimized Pending List:** Removed N+1 query pattern in `getPendingEmployeesData` using single `prisma.punch.groupBy`. Added accessible `<ConfirmIgnoreModal />` with focus trap and Escape handler. Added "Diabaikan" tab with reversible "Pulihkan" (Restore) action.
   - **Actionable Empty State:** Added guiding empty state ("Pastikan mesin terhubung dan perangkat sudah disetujui...").
   - **Testing & Gates:** 88 tests passing across 18 test files; Next.js production build clean across all 21 routes. Delivery gate documented in `docs/delivery-gate-F2.md`.
2. **Milestone F1 Execution (Fix Pack: Schema, Nomor Induk, Photo & PIN Aliases):**
   - **Schema & Migration:** Added `employeeNo String? @unique`, `photoPath String?`, `photoUpdatedAt DateTime?` to `Employee`. Created `EmployeePinAlias` model (`pin unique`, `employeeId`). Generated and deployed migration `20261123150000_f1_employee_no_photo_pin_alias` with automatic backfill of `employeeNo = pin` for existing ACTIVE employees.
   - **Non-Destructive Merge:** Refactored `mergePendingEmployee` to eliminate `prisma.punch.updateMany`. All raw hardware punches remain untouched. Re-enrolled PINs are recorded in `EmployeePinAlias` table atomically, fully eliminating unique constraint collision risks `unique([deviceId, pin, punchTime])`.
   - **Unified Punch Resolution:** Updated `AdmsIngestService` (`ingestAttLog`, `ingestUserInfo`, `backfillEmployeeAttendance`), `ScheduleService.recomputeEmployeeDays`, `getLiveBoardData`, `getEmployeesData`, `getEmployeeDetail`, `getRawPunchesForDay`, and report data assembly to dynamically resolve punches across primary PINs and all aliases (`[employee.pin, ...pinAliases]`).
   - **ACC Dialog & Validation:** Added required, prefilled, and editable Nomor Induk (NIK) input to `ApproveModal` in `PendingList.tsx`. Enforced unique NIK validation before activating employees.
   - **Testing & Verification:** Added `tests/merge-collision.test.ts` verifying non-destructive merge and collision safety. Total test suite expanded to 85 passing tests across 17 files. Next.js production build passed with 0 errors across all 21 routes. Delivery gate documented in `docs/delivery-gate-F1.md`.
2. **Milestone F0 Execution (Fix Pack: Auth Enforcement & Role Matrix):**
   - **Verification:** Audited all external review findings; verified missing `/login`, missing `proxy.ts`, unauthenticated server actions/endpoints, and anonymous user creation vulnerabilities.
   - **Authentication Pages:** Built accessible `/login` page and one-time `/setup` page (active only when 0 users exist) in Bahasa Indonesia per `DESIGN.md`.
   - **Edge Proxy & Guards:** Added `src/proxy.ts` (Next.js 16 Edge proxy) redirecting unauthenticated visitors to `/login`, and layered server-side guards `requireSession()` / `requireRole()` across all server actions, SSE stream, and reports export.
   - **Role Matrix Enforced:** Configured role hierarchy (`ADMIN`, `HR`, `VIEWER`). Blocked mutations and exports for `VIEWER` at server level and hid controls in UI.
   - **Admin Bootstrap:** Built idempotent `npm run create-admin` script reading environment variables or prompting. Disabled public sign-up in Better Auth (`disableSignUp: true`).
   - **Attribution & Security:** Replaced `prisma.user.findFirst()` and `admin@hris.local` hacks with real `session.user.id` in `Adjustment`, `AuditLog`, and export routes. Implemented login sliding-window rate limiting. Enforced 32+ character `BETTER_AUTH_SECRET` fail-fast validation.
   - **Testing & Gates:** Added 19 new tests in `tests/auth-guard.test.ts` and `tests/auth-actions.test.ts`. 81 tests passing (100%), Next.js production build succeeded with 0 errors across all 21 routes. Delivery gate documented in `docs/delivery-gate-F0.md`.
2. **Section 0 Requirements (Completed in M0):**
   - Initialized Git repository with strict `.gitignore` excluding `reference/` (which holds sensitive employee personal data).
   - Loaded antislop rules and announced session mode: `antislop active: during (session override)`.
   - Inspected all 11 sheets of `reference/1_StandardReport.xls` programmatically via script.
   - Authored `docs/export-spec.md` with full sheet layouts and column matrices.
   - Generated `DESIGN.md` following antislop-ui guidelines; ran `contrast-check.py` on all color pairs in light and dark modes (all >= 5:1).
   - Created `docs/design-decisions.md` skeleton with written one-line reasons per R-31.
   - Authored `docs/PLAN.md` with phased implementation plan and assumptions.
   - User reviewed and approved Section 0 deliverables.
2. **Milestone M0 Execution (Completed & Committed):**
   - Declared Design Read: `dial ENERGY 1 / RHYTHM 1 / MOTION 1`.
   - Scaffolded Next.js App Router project with TypeScript strict, Tailwind CSS, and ESLint.
   - Configured Docker development environment (`docker-compose.yml` with PostgreSQL 16).
   - Designed comprehensive Prisma schema with `timestamptz` and string IDs, and generated committed initial SQL migration.
   - Configured Better Auth with Prisma adapter and argon2id password hashing.
   - Created centralized Indonesian UI dictionary (`src/lib/i18n/id.ts`) with 0 em dashes (verified by automated test).
   - Implemented structured logging with `pino` (`src/lib/logger.ts`) and health check endpoint (`/api/health`).
   - Built ergonomic App Shell: semantic collapsible sidebar, mobile drawer with Escape-to-close, working Light/Dark theme toggle, header with SSE badge, and live board shell.
   - Delivery gate report `docs/delivery-gate-M0.md`.
3. **Milestone M1 Execution (Completed & Committed):**
   - ADMS protocol abstraction (`src/server/adms/`): `types.ts`, `responder.ts`, `capture.ts`, and `command.ts`.
   - Privacy & UU PDP Compliance: Biometric payload tables (`FP`, `FACE`, `BIOPHOTO`) acknowledged with 200 OK and immediately discarded.
   - Raw telemetry capture (`device_raw_request`) with 1MB payload truncation guard and retention pruning.
   - Device simulator script (`scripts/simulate-device.ts`) and test fixtures in `tests/fixtures/adms/`.
   - Device registry UI (`/devices`) with device list, pending filter, approval action, detail editor, user list command dispatcher, telemetry viewer, and ingest error viewer.
   - Delivery gate report `docs/delivery-gate-M1.md`.
4. **Milestone M2 Execution (Completed & Committed):**
   - Resilient ADMS parser (`src/server/adms/parser.ts`) handling ATTLOG and USERINFO/OPERLOG payloads, CRLF, LF, trailing whitespace, and isolating malformed lines into `IngestError`.
   - Timezone & date utilities (`src/server/adms/date-utils.ts`) converting device local times to UTC dates and business date strings in configurable timezone (`Asia/Jakarta`, UTC+7).
   - Idempotent ingestion pipeline (`src/server/adms/ingest.ts`) with unique constraint `(deviceId, pin, punchTime)`, 60-second duplicate tap collapsing, clock drift detection (> 5 minutes), and automatic unknown PIN enrollment into `Employee` with `PENDING` status.
   - Historical punch backfill engine aggregating stored punches into `AttendanceDay` records on employee approval or merge.
   - "Menunggu ACC" Pending Employees Queue UI (`/employees/pending`) with selection toolbar, approve modal, merge modal, and ignore action under Partial Prerendering.
   - Delivery gate report `docs/delivery-gate-M2.md`.
5. **Milestone M3 Execution (Completed & Committed):**
   - **Pure Rules Engine (`src/server/attendance/engine.ts`):** Authored `computeAttendanceDay` as a pure, deterministic function covering normal on-time, late only, early leave only, both late and early, single punch before midpoint 13:30 (Masuk without Keluar), single punch after midpoint 13:30 (Keluar without Masuk), zero punches, holiday/libur, and special leave codes.
   - **Golden Test Acceptance (`tests/golden.test.ts`):** Evaluated all 20 employees and 600 employee-days from `reference/1_StandardReport.xls` with 0 mismatches across late counts, late minutes, early leave counts, early leave minutes, real work durations, and present days.
   - **Shift & Schedule Service (`src/server/attendance/schedule.ts`):** Seeded default Shift 1 (09:00 - 18:00, 540 min) and employee attendance recomputation runner.
   - **Schedules Management UI (`/schedules`):** Shift manager (`ShiftManager.tsx`) and monthly schedule grid (`ScheduleGrid.tsx`) with Indonesian day abbreviations (SIL, RAB, KAM, JUM, SAB, MIN, SEN) under Partial Prerendering (`<Suspense>`).
   - Delivery gate report `docs/delivery-gate-M3.md`.
6. **Milestone M4 Execution (Completed & Committed):**
   - **Live Event Broker (`src/server/live/events.ts`):** In-memory circular replay buffer for last 100 events, event publisher, listener subscription, and `Last-Event-ID` resume support.
   - **Live Ingestion Hook (`src/server/adms/ingest.ts`):** Wired `publishLiveEvent("TAP", ...)` on successful punch ingestion to notify connected SSE clients in real-time.
   - **SSE Stream Endpoint (`src/app/api/live/stream/route.ts`):** Real-time `text/event-stream` route handler with keep-alive ping interval (20s) and graceful client disconnection cleanup.
   - **Live Board Server Action (`src/app/actions/live.ts`):** Parallel querying with `await connection()` for real-time counts, device health status, and recent 50 taps ledger with employee PIN name resolution.
   - **Live Board Component (`src/app/LiveBoard.tsx`, `src/app/page.tsx`):** Connection indicator, automated polling fallback, device health strip, 5-column live count grid, live tap ledger with 200ms opacity transition, and PPR loading skeleton.
   - **Daily Statistics (`src/app/statistics/StatisticsView.tsx`, `src/app/statistics/page.tsx`, `src/app/statistics/actions.ts`):** Date picker, 4 KPI cards, pure accessible SVG 30-day trend chart with screen-reader table fallback, incomplete single-punches list, absent employees list, department breakdown, and top late leaderboard.
   - Delivery gate report `docs/delivery-gate-M4.md`.
7. **Milestone M5 Execution (Completed & Committed):**
   - **Employee Directory (`src/app/employees/`):** Paginated directory (`EmployeeList.tsx`, `actions.ts`) with search by PIN or name, department filter, status filter, and punch count aggregation via `groupBy`.
   - **Employee Detail View (`src/app/employees/[id]/`):** Full 30-day monthly calendar tabulation (`EmployeeDetailView.tsx`) with Indonesian weekday abbreviations (SIL, RAB, KAM, etc.), shift codes, in/out timestamps, late/early minutes, real work durations, and status badges.
   - **Attendance Records (`src/app/attendance/`):** Paginated per employee-day records table (`AttendanceLedger.tsx`, `actions.ts`), raw punches inspector modal with exact terminal timestamps, and audited manual adjustment modal with mandatory reasons and `AuditLog` records.
   - Delivery gate report `docs/delivery-gate-M5.md`.
8. **Milestone M6 Execution (Completed):**
   - **Report Data Assembly (`src/server/reports/data.ts`):** Direct derivation of report datasets from `AttendanceDay`, `Punch`, `Employee`, and `ScheduleAssignment` records with dynamic calculation fallback for uncalculated dates.
   - **ExcelJS XLSX Generator (`src/server/reports/exceljs-generator.ts`):** Generates modern, full-fidelity XLSX workbooks reproducing Sheet 1 "Jadwal Info", Sheet 2 "Stat. Absen", Sheet 3 "Lap. Log Absen", Sheet 4 "Exception Stat.", and Sheets 5..N "Kartu Laporan" with thin borders, light gray header fills (`#F1F5F9`), wrapped cells, and frozen panes.
   - **SheetJS Legacy BIFF8 Generator (`src/server/reports/sheetjs-generator.ts`):** Generates binary BIFF8 XLS workbooks using the official SheetJS tarball (`https://cdn.sheetjs.com`) with identical sheet names, cell merges, and numbers.
   - **Streaming Download API (`src/app/api/reports/export/route.ts`):** Direct binary download route handler with 366-day range capping, content-disposition filenames (`Laporan-Absensi_YYYY-MM-DD_YYYY-MM-DD.xlsx`), and audit trail logging (`EXPORT_REPORT`) to `AuditLog`.
   - **Reports Configuration & Multi-Tab Preview UI (`src/app/reports/`):**
     - Export dialog card (`ReportsView.tsx`) with start/end date inputs, quick presets (September 2026, Bulan Ini), department filter, sheet checkboxes, and format selector.
     - On-screen multi-sheet preview tabs allowing administrative review of all 5 sheet layouts prior to downloading.
     - Partial Prerendering via `<Suspense fallback={<ReportsSkeleton />}>`.
   - **Automated Testing & Build Verification:**
     - Expanded test suite to **57 passing tests across 13 test files** (`tests/export.test.ts` verifying XLSX and BIFF8 XLS re-read totals match target employee Marwan Sevanta 22090011).
     - Production build (`npm run build`) succeeded with 0 errors across all 19 routes.
     - Delivery gate report `docs/delivery-gate-M6.md`.
9. **Milestone M7 Execution (Completed):**
   - **Settings Module (`src/app/settings/`):**
     - Complete Indonesian localization dictionary for settings, users, and audit logs with 0 em dashes (`src/lib/i18n/id.ts`).
     - Server actions (`src/app/settings/actions.ts`): `getSettingsData`, `updateSystemSettings`, and `createUserAccount` with input validation, argon2id password hashing, and `AuditLog` event recording.
     - Loading skeleton with accessibility attributes (`aria-busy="true"`, `aria-label`) (`SettingsSkeleton.tsx`).
     - Comprehensive tabbed settings view (`SettingsView.tsx`) featuring General Configuration (timezone, grace minutes, duplicate window, overtime switch), User Management table with "Tambah Pengguna" modal, and Audit Trail Viewer.
     - Partial Prerendered page (`src/app/settings/page.tsx`) with dynamic streaming.
   - **Security & Privacy Audit:**
     - UU PDP Compliance: verified biometric payloads (`FP`, `FACE`, `BIOPHOTO`) are acknowledged with `OK` and discarded without DB storage.
     - Password Security: Argon2id via `@node-rs/argon2`.
     - Structured logging with Pino: passwords and sensitive data are never logged.
   - **Accessibility & Responsive Pass:**
     - Evaluated all color pairs with `contrast-check.py`; adjusted amber, rose, and sky status badges to ensure > 5:1 contrast across light and dark modes per R-25.
     - Tested viewports from mobile (375px) to tablet (768px) and desktop (1440px) with responsive tables, form stacking, and dialogs.
     - Explicit Empty, Loading, and Error states verified across all application routes.
   - **Production Deployment Suite:**
     - Multi-stage non-root `Dockerfile` using Node 22 Alpine, dedicated `nextjs` user (UID 1001), and Next.js standalone output.
     - Production `docker-compose.yml` with services: `postgres` (healthchecked), `app` (Next.js standalone), `caddy` (reverse proxy with TLS & SSE streaming), and `backup` (nightly pg_dump with 30-day retention).
     - `Caddyfile` with `flush_interval -1` for low-latency Server-Sent Events.
     - Database automation scripts: `scripts/backup.sh` (compressed timestamped backup) and `scripts/restore.sh` (safe database restoration).
     - Comprehensive `README.md` documenting architecture, DNS records, firewall ports, ZKTeco ADMS device setup, simulator testing, and DR procedures.
   - **Verification:**
     - Vitest suite expanded to **61 passing tests across 14 test files** (`tests/settings.test.ts` added).
     - Next.js production build succeeded with exit code 0 across all 19 routes with standalone output.
     - Delivery gate report `docs/delivery-gate-M7.md`.
10. **Milestone M8 Execution (Completed):**
    - **Code Comment Hygiene (`antislop-code`):** Audited all source files in `src/` against the antislop code comment checklist. Removed 130 lines of decorative separators (`// ------`), obvious labels, and redundant JSX comments across 19 files.
    - **Scope Guardrail Held:** Only comments modified; zero executable logic, identifiers, formatting, or control flow altered.
    - **Verification:** Vitest passed 61 of 61 tests across 14 suites; Next.js production build succeeded with 0 errors across all 19 routes; 0 em dashes verified by `tests/antislop.test.ts`.
    - **Final Delivery Gate:** Full audit report documented in `docs/delivery-gate-M8.md`.

---

## Next Item
* **Project Status:** All milestones (M0 through M8) fully completed, verified, and delivered per `docs/master-prompt.md`. Ready for production deployment.

---

## Decisions Made
1. **Dials:** ENERGY 1 / RHYTHM 1 / MOTION 1 held consistently across all views.
2. **Typography:** `Inter` font stack with tabular numbers for timestamps and matrices; `JetBrains Mono` reserved for raw telemetry.
3. **Database Driver:** `@prisma/adapter-pg` with `pg` connection pool integrated with Prisma 7 and Better Auth.
4. **Offline Resilience:** System fonts with Inter fallback configured to ensure Next.js builds run without external network font fetch failures.
5. **Navigation:** Real routes created for all 9 Section 4 modules with clear milestone indicators, preventing 404s and dead links.
6. **Biometric Privacy (UU PDP):** Biometric payload tables (`FP`, `FACE`, `BIOPHOTO`) acknowledged with 200 OK and immediately discarded.
7. **Line-by-Line Error Isolation:** Corrupted lines in ADMS payloads captured into `IngestError` without rejecting valid punches in the same batch.
8. **Composite Deduplication:** `unique(deviceId, pin, punchTime)` and 60-second duplicate tap collapsing guarantee idempotent ingestion.
9. **Pure Deterministic Calculation:** `computeAttendanceDay` implemented as a pure function with zero database side-effects, enabling instant replay and testing.
10. **Shift Midpoint Classification:** Single punch days are partitioned at the shift midpoint (13:30) as Masuk without Keluar or Keluar without Masuk.
11. **Real Work Derivation:** Real work duration is computed as `Normal Work - Total Exception Minutes (Late + Early Leave + Absent)`, matching the reference report across all 20 employees.
12. **Manual Overtime Restriction:** Overtime is default OFF matching the sample report where late punches show 0:00 overtime without an approved manual record.
13. **Matrix Weekday Notation:** Monthly schedule grid reproduces exact Indonesian day abbreviations (SIL, RAB, KAM, JUM, SAB, MIN, SEN) matching Sheet 1 of the standard report.
14. **Circular Buffer Replay for SSE:** An in-memory circular buffer of 100 events allows EventSource clients to resume with `Last-Event-ID` without missing punches during network blips.
15. **SSE Automatic Polling Fallback:** Client automatically falls back to interval polling if EventSource encounters repeated reconnection failures, ensuring high availability.
16. **Clock Drift Threshold:** Machine time divergence exceeding 5 minutes relative to server time triggers an explicit warning badge to prevent inaccurate punch attribution.
17. **Pure Accessible SVG Trend Chart:** Attendance trend chart is implemented in pure responsive SVG with ARIA description and screen-reader data table to guarantee accessibility in both themes without heavy charting libraries.
18. **Request-time Rendering via `connection()`:** Live board and daily stats data loaders invoke `await connection()` to dynamically fetch real-time database state during Next.js 16 Partial Prerendering.
19. **Employee-PIN Punch Aggregation via `groupBy`:** Rather than creating artificial foreign keys between mutable employee records and raw immutable device punches, punches are aggregated dynamically by PIN, keeping physical telemetry decoupled from HR profile edits.
20. **Multi-Day Calendar Tabulation on Detail View:** The employee detail view tabulates all days of the month with Indonesian weekday codes (SIL, RAB, KAM, etc.) and attendance flags, mirroring the employee's physical report card (Kartu Laporan).
21. **Mandatory Operational Reason for Adjustments:** Any manual modification to firstIn, lastOut, or status requires a validated reason (min. 5 chars) written to both Adjustment and AuditLog tables per R-26 / R-31.
22. **PPR Streaming Shell for Dynamic Route `/employees/[id]`:** Wrapped the dynamic employee profile view in Suspense to satisfy Next.js 16 Partial Prerendering while streaming personalized calendar data.
23. **Audit Trail Immutability:** Adjusted attendance records retain both the original device timestamps in raw punches and the adjusted values in `AttendanceDay` flagged with `MANUAL_ADJUSTED`.
24. **Dual-Format Architecture (ExcelJS & SheetJS):** Modern ExcelJS delivers styled XLSX with fills, fonts, and freezes; official SheetJS tarball generates binary BIFF8 XLS to ensure 100% legacy compatibility with hardware vendor software.
25. **Direct AttendanceDay Derivation for Report Totals:** Every cell in `Stat. Absen`, `Exception Stat.`, and `Kartu Laporan` queries `AttendanceDay` records directly, guaranteeing mathematical congruence between on-screen views and downloaded spreadsheets.
26. **366-Day Date Range Cap:** Limits maximum export period to 366 days to prevent Node runtime heap memory exhaustion during workbook compilation.
27. **Streamed File Delivery with Audit Attribution:** Report downloads are streamed directly via HTTP route handler with content-disposition and recorded in `AuditLog` table with user, format, date range, and record counts.
28. **Multi-Tab On-Screen Preview:** A client-side tabbed layout renders identical tabular data across all 5 sheets (Jadwal Info, Stat. Absen, Lap. Log Absen, Exception Stat., Kartu Laporan) before downloading.

---

## Assumptions
1. PostgreSQL with UTC timestamps will store all business timestamps; business dates will be evaluated in `Asia/Jakarta` (WIB, UTC+7).
2. Device push protocol `/iclock/*` will be handled on a dedicated HTTP endpoint/subdomain without forced HTTPS redirect.
3. Biometric templates (`FP`, `FACE`, `BIOPHOTO`) from the device will be immediately acknowledged and discarded in strict compliance with Indonesian personal data protection law (UU PDP).
4. Overtime calculation is default OFF (matching the sample report) and requires an explicit approved record when enabled.

---

## Open Questions for User
1. **Device Host Routing:** For production deployment, do you plan to use a dedicated subdomain (e.g. `adms.yourdomain.com`) without HTTPS redirect in Caddy, or a dedicated port (e.g. `:8080`)?
2. **Reference Target Clarification:** In `StandardReport.xls`, column `AFL (Hari)` is 0 for all employees. What is the business definition of AFL in your organization? (Will remain 0 until defined).
