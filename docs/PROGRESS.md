# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M1 (ADMS Capture Mode, Simulator, Device Registry/Approval, Raw Request Viewer)
* **Status:** COMPLETED (Awaiting user "continue" to begin Milestone M2)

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
3. **Milestone M1 Execution (Completed):**
   - **ADMS Protocol Abstraction (`src/server/adms/`):**
     - Authored `types.ts`, `responder.ts`, `capture.ts`, and `command.ts` behind small, isolated interfaces per Section 2.
     - Handshake response starting with `GET OPTION FROM: <SN>` and key-value options (`Realtime=1`, `Delay=30`, `TimeZone=7`).
     - Upload acknowledgments (`OK`), command polling responses (`C:<ID>:<CMD>`), and device result recording.
   - **Privacy & UU PDP Compliance:**
     - Biometric payload tables (`FP`, `FACE`, `BIOPHOTO`) are acknowledged with `200 OK` and immediately discarded without writing to database or disk.
   - **Raw Telemetry Capture & Auto-Registration:**
     - Implemented `/iclock/cdata` (GET handshake, POST data upload), `/iclock/getrequest` (GET command poll), and `/iclock/devicecmd` (POST result reporter).
     - Every request captured into `device_raw_request` with 1MB payload truncation guard and retention pruning.
     - Unknown serial numbers automatically registered with `PENDING` status for admin review.
     - Graceful DB fallback logic prevents terminal push loops from stalling if database connection is temporarily interrupted.
   - **Device Simulator & Test Fixtures:**
     - Authored `scripts/simulate-device.ts` replaying handshake, 7-line ATTLOG batches, USERINFO, and corrupted/duplicate lines against localhost.
     - Sanitized fixtures in `tests/fixtures/adms/` (`handshake.json`, `attlog_batch.txt`, `userinfo.txt`, `duplicate_and_bad_lines.txt`).
   - **Device Management & Telemetry UI (`/devices`):**
     - Device registry card list (`DeviceList.tsx`) displaying serial number, connection status, IP, firmware, push version, punch counters, and ingest error count.
     - Pending approval action (`approveDevice`) elevating unknown terminals from `PENDING` to `ACTIVE`.
     - Device detail editing form (`updateDevice`) for terminal name and timezone adjustments.
     - Remote device command dispatcher (`requestUserListFromDevice`) queuing `DATA USER` commands to `device_command`.
     - Telemetry inspector (`RawRequestViewer.tsx`) featuring SN filtering, structured JSON query/header expansion, and monospace raw payload inspection.
     - Error monitor (`IngestErrorViewer.tsx`) highlighting bad lines with error categorization.
     - Implemented Next.js 16 Partial Prerendering (PPR) using `<Suspense>` streaming boundaries and animated loading skeletons (R-27 compliant).
   - **Automated Testing & Verification:**
     - Expanded Vitest test suite to 16 passing tests across 4 test suites:
       - `tests/antislop.test.ts` (1 test): 0 em dashes across all `src/` files.
       - `tests/adms.test.ts` (10 tests): protocol responders, route handlers, and UU PDP biometric discard.
       - `tests/env.test.ts` (3 tests): environment schema and validation.
       - `tests/auth.test.ts` (2 tests): argon2id password hashing and Better Auth instance.
     - Next.js production build (`npm run build`) succeeded with 0 compilation errors across all 15 routes.
     - Authored `docs/delivery-gate-M1.md` with measurable evidence.

---

## Next Item
* **Milestone M2:** Parser, ingestion pipeline, idempotency, pending-enrollment queue, and approval/merge/backfill.
  - Implement resilient tab-separated line parser in `src/server/adms/parser.ts` with error isolation to `IngestError`.
  - Transactional punch ingestion with composite deduplication `(deviceId, pin, punchTime)`.
  - "Menunggu ACC" employee approval queue (`/employees/pending`) allowing name/department assignment and historical punch backfill.

---

## Decisions Made
1. **Dials:** ENERGY 1 / RHYTHM 1 / MOTION 1 held consistently across all views.
2. **Typography:** `Inter` font stack with tabular numbers for timestamps and matrices; `JetBrains Mono` reserved for raw telemetry.
3. **Database Driver:** `@prisma/adapter-pg` with `pg` connection pool integrated with Prisma 7 and Better Auth.
4. **Offline Resilience:** System fonts with Inter fallback configured to ensure Next.js builds run without external network font fetch failures.
5. **Navigation:** Real routes created for all 9 Section 4 modules with clear milestone indicators, preventing 404s and dead links.
6. **Biometric Privacy (UU PDP):** Biometric payload tables (`FP`, `FACE`, `BIOPHOTO`) acknowledged with 200 OK and immediately discarded.
7. **Resilient ADMS Capture:** Catch-all error isolation ensures terminals always receive standard protocol acknowledgments even during transient database reconnects.
8. **PPR Streaming Architecture:** Devices page wrapped in `<Suspense>` boundary with custom skeleton to support Next.js 16 Partial Prerendering.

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
