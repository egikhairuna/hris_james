# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M2 (Parser, Ingestion Pipeline, Idempotency, Pending-Enrollment Queue, Approval, Merge & Backfill)
* **Status:** COMPLETED (Awaiting user "continue" to begin Milestone M3)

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
4. **Milestone M2 Execution (Completed):**
   - **Resilient ADMS Parser (`src/server/adms/parser.ts`):**
     - Parses tab-separated text lines from ATTLOG and USERINFO/OPERLOG payloads.
     - Supports both standard positional columns and key-value formats.
     - Resilient line-by-line parsing: handles CRLF, LF, trailing whitespace, and blank lines.
     - Error isolation: corrupted/malformed lines are logged to `IngestError` without rejecting valid punches in the batch.
   - **Timezone & Date Utilities (`src/server/adms/date-utils.ts`):**
     - Accurately converts device timestamp strings (`YYYY-MM-DD HH:MM:SS`) to UTC Dates using the device's configured timezone (default: `Asia/Jakarta`, WIB, UTC+7).
     - Formats UTC dates to business date strings (`YYYY-MM-DD`) with midnight boundary protection.
   - **Idempotent Ingestion Pipeline (`src/server/adms/ingest.ts`):**
     - Idempotent punch storage enforced by unique constraint `(deviceId, pin, punchTime)`.
     - 60-second duplicate tap collapsing for identical PINs.
     - Clock drift detection (> 5 minutes difference between punch time and receive time).
     - Automatic enrollment of unknown PINs into `Employee` with `PENDING` status for administrator review.
     - Historical attendance backfill engine aggregating stored punches into `AttendanceDay` records upon employee approval or merge.
   - **Push Endpoint Integration (`src/app/iclock/cdata/route.ts`):**
     - Integrated `POST /iclock/cdata` to stream ATTLOG and USERINFO payloads directly through the ingestion service with error safety.
   - **"Menunggu ACC" Pending Employee Queue (`/employees/pending`):**
     - Server actions in `actions.ts` covering data fetching, approval, merge, ignore, and bulk approval.
     - Client component `PendingList.tsx` with selection toolbar, approve modal (name, department, join date), merge modal (PIN re-attribution), and ignore action.
     - Partial Prerender (PPR) architecture using `<Suspense>` with animated loading skeleton (`PendingLoadingSkeleton`).
   - **Automated Testing & Verification:**
     - Expanded Vitest test suite to 30 passing tests across 6 test suites:
       - `tests/antislop.test.ts` (1 test): 0 em dashes across all `src/` files.
       - `tests/parser.test.ts` (9 tests): fixture parsing, key-value formats, CRLF handling, error isolation, date conversions.
       - `tests/ingest.test.ts` (5 tests): idempotency, duplicate collapsing, clock drift warning, unknown PIN enrollment, attendance backfill.
       - `tests/adms.test.ts` (10 tests): protocol responders, route handlers, UU PDP biometric discard.
       - `tests/env.test.ts` (3 tests): environment schema and validation.
       - `tests/auth.test.ts` (2 tests): argon2id password hashing and Better Auth instance.
     - Next.js production build (`npm run build`) succeeded with 0 compilation errors across all 15 routes.
     - Authored `docs/delivery-gate-M2.md` with measurable evidence.

---

## Next Item
* **Milestone M3:** Shifts, schedules, holidays, rules engine + golden test against sample.
  - Implement shift CRUD and monthly schedule assignments matching `reference/1_StandardReport.xls`.
  - Pure deterministic `computeAttendanceDay` calculation engine (late minutes, early leave, worked minutes, absent minutes).
  - Golden test script `scripts/import-reference.ts` verifying calculation output against all 20 employees in the sample report with mismatch table.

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
9. **Automatic Pending Enrollment:** Unregistered PINs are enrolled with status `PENDING` so unverified taps never pollute official attendance records before HR approval.
10. **Historical Punch Backfill:** Approving or merging a pending employee triggers an immediate punch rollup to create initial `AttendanceDay` records.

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
