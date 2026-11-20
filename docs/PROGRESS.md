# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M3 (Shifts, Schedules, Holidays, Pure Rules Engine & Golden Test)
* **Status:** COMPLETED (Awaiting user "continue" to begin Milestone M4)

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
5. **Milestone M3 Execution (Completed):**
   - **Pure Rules Engine (`src/server/attendance/engine.ts`):**
     - Authored `computeAttendanceDay` as a pure, deterministic function with zero side effects.
     - Table-driven calculation covering: normal on-time, late only, early leave only, both late and early on the same day, single punch before midpoint 13:30 (MASUK with no keluar: late counted, absent = 540 - late), single punch after midpoint 13:30 (KELUAR with no masuk: early leave counted, absent = 540 - early), zero punches (ABSENT, 540 min), cross-midnight shifts, holiday/libur, special leave codes (25 Cuti, 26 Keluar, Sakit, Izin), and manual adjustments overlay.
     - Proved exact mathematical formula for `Jam Kerja Real`: `Normal Work (270h = 16200m) - Total Exception Minutes (Late + Early + Absent)`.
   - **Golden Test Acceptance (`tests/golden.test.ts`, `scripts/import-reference.ts`):**
     - Evaluated all 20 employees and 600 employee-days from `reference/1_StandardReport.xls`.
     - Verified 100% exact match across all 20 employees with **0 mismatches** in late counts, late minutes, early leave counts, early leave minutes, real work durations, and present days.
     - Target employee Marwan Sevanta 22090011: Late 9x (1031m), Early 12x (1070m), Real Work 148:01, Hari Absen 30/21. (100% Match)
   - **Shift and Schedule Service (`src/server/attendance/schedule.ts`):**
     - Default seed shift: Shift 1 (09:00 - 18:00, 540 min, 0 grace, 0 break).
     - Employee attendance recomputation runner updating `attendance_day` records upon schedule changes.
   - **Schedules Management UI (`/schedules`):**
     - Shift manager (`ShiftManager.tsx`) with shift listing, add shift modal, and edit shift capabilities.
     - Monthly schedule matrix (`ScheduleGrid.tsx`) reproducing Sheet 1 "Jadwal Info" with Indonesian day abbreviations (SIL, RAB, KAM, JUM, SAB, MIN, SEN), sticky PIN/Name columns for mobile, and quick cell assignment modal (Shift 1, 25 Cuti, 26 Keluar, Libur).
     - Next.js 16 Partial Prerendering (PPR) using `<Suspense>` with animated loading skeleton (`SchedulesLoadingSkeleton`).
   - **Automated Testing & Verification:**
     - Expanded Vitest test suite to 43 passing tests across 8 test suites:
       - `tests/antislop.test.ts` (1 test): 0 em dashes across all `src/` files.
       - `tests/golden.test.ts` (2 tests): golden test on all 20 employees and target Marwan Sevanta 22090011.
       - `tests/rules.test.ts` (11 tests): table-driven engine cases.
       - `tests/parser.test.ts` (9 tests): fixture parsing, CRLF, error isolation.
       - `tests/ingest.test.ts` (5 tests): idempotency, duplicate collapsing, clock drift, backfill.
       - `tests/adms.test.ts` (10 tests): protocol responders, route handlers, UU PDP biometric discard.
       - `tests/env.test.ts` (3 tests): environment schema.
       - `tests/auth.test.ts` (2 tests): argon2id hashing.
     - Next.js production build (`npm run build`) succeeded with 0 compilation errors across all 15 routes.
     - Authored `docs/delivery-gate-M3.md` with measurable evidence.

---

## Next Item
* **Milestone M4:** Live board (home page via SSE) + daily statistics + devices health.
  - Real-time tap feed powered by SSE stream on `/api/live/stream`.
  - Today's live count cards from real data: Sudah Masuk, Belum Masuk, Terlambat, Sudah Pulang, Belum Terjadwal/Libur.
  - Connection state indicator (Live / Reconnecting / Offline) with SSE resume (`Last-Event-ID`).
  - Device health strip with clock drift warning.
  - Daily statistics page with date picker, department breakdowns, and accessible charts.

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
