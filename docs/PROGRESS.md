# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M4 (Live Board SSE, Daily Statistics & Devices Health)
* **Status:** COMPLETED (Awaiting user "continue" to begin Milestone M5)

---

## Done Items
1. **Section 0 Requirements (Completed in M0):**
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
6. **Milestone M4 Execution (Completed):**
   - **Live Event Broker (`src/server/live/events.ts`):** In-memory circular replay buffer for last 100 events, event publisher, listener subscription, and `Last-Event-ID` resume support.
   - **Live Ingestion Hook (`src/server/adms/ingest.ts`):** Wired `publishLiveEvent("TAP", ...)` on successful punch ingestion to notify connected SSE clients in real-time.
   - **SSE Stream Endpoint (`src/app/api/live/stream/route.ts`):** Real-time `text/event-stream` route handler with keep-alive ping interval (20s) and graceful client disconnection cleanup.
   - **Live Board Server Action (`src/app/actions/live.ts`):** Parallel querying with `await connection()` for real-time counts (Sudah Masuk, Belum Masuk, Terlambat, Sudah Pulang, Belum Terjadwal), device health status, and recent 50 taps ledger with employee PIN name resolution.
   - **Live Board Component (`src/app/LiveBoard.tsx`, `src/app/page.tsx`):**
     - Connection status indicator (`Real-time Aktif` with emerald pulse, `Menghubungkan ulang...`, `Mode Polling`).
     - Automated fallback to interval polling if EventSource encounters connection issues.
     - Device health strip with clock drift warning (>5 min) and last seen status.
     - 5-column live count grid with responsive mobile reflow (2 columns on 375px).
     - Live tap ledger table with 200ms subtle opacity transition (`motion-safe:transition-opacity motion-safe:duration-200`) respecting `prefers-reduced-motion`.
     - Honest empty state with descriptive Indonesian copy and loading skeleton for Partial Prerendering.
   - **Daily Statistics Server Action (`src/app/statistics/actions.ts`):** Computes attendance rate percentage, average late minutes, total early leave, incomplete punches list ("Perlu Perhatian"), absent employees list, department breakdown, top 5 late employees leaderboard, and 30-day historical trend.
   - **Daily Statistics View (`src/app/statistics/StatisticsView.tsx`, `src/app/statistics/page.tsx`):**
     - Date picker with quick presets ("Hari Ini", "Sampel 01/09").
     - 4 KPI metric summary cards.
     - Pure accessible SVG 30-day trend chart with high contrast gridlines, gradients, and screen-reader data table fallback.
     - Two-column detail tables for incomplete single-punches and absent employees.
     - Department breakdown table and top late leaderboard.
     - Partial Prerendering with animated loading skeleton (`StatisticsSkeleton`).
   - **Automated Testing & Build Verification:**
     - Expanded test suite to 49 passing tests across 10 test files (`tests/live.test.ts`, `tests/statistics.test.ts`, `tests/antislop.test.ts`).
     - Production build (`npm run build`) succeeded with 0 errors across 17 routes.
     - Delivery gate report `docs/delivery-gate-M4.md`.

---

## Next Item
* **Milestone M5:** Employees, attendance records, adjustments + audit log.
  - Employees directory with search, department filter, status filter, and pagination.
  - Employee detail view with schedule history, monthly calendar, and adjustments list.
  - Attendance records per employee-day with raw punches viewer.
  - Manual adjustments with mandatory reason and audit trail.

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
