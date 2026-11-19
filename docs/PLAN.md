# Master Implementation Plan: Absensi

> **App Name:** Absensi (Real-Time Attendance Web App)  
> **Framework & Stack:** Next.js App Router (latest stable), TypeScript strict, Tailwind CSS, PostgreSQL, Prisma, SSE via Postgres LISTEN/NOTIFY, Docker Compose.  
> **Target Audience:** Internal Indonesian HR and management (initially 20 employees, single department `JAMES BOOGIE`, expandable to multiple departments and devices).

---

## 1. Assumptions

1. **Database & IDs:** PostgreSQL 16+ using UTC timestamps (`timestamptz`) everywhere; all business date calculations use configured timezone (default: `Asia/Jakarta`, UTC+7). All record IDs use `cuid2` or `uuidv4`. Employee PIN is stored strictly as a string to preserve leading zeros.
2. **Device Hardware Protocol:** ZKTeco ADMS push terminal sends outbound HTTP requests to `/iclock/*`. Timestamps from the device have no timezone indicator, so they are interpreted in the device's configured timezone. Unknown serial numbers are auto-enrolled with status `PENDING_DEVICE` until approved by an administrator. Biometric binary tables (`FP`, `FACE`, `BIOPHOTO`) are acknowledged with standard responses and immediately discarded to comply with Indonesian privacy law (UU PDP).
3. **Attendance Calculation Model:** `AttendanceDay` is a pure, deterministic derived table computed from raw punches, shift schedules, and manual adjustments. Overtime is disabled by default (matching the reference sample where post-21:00 punches show 0:00 overtime) and requires an explicit approved record when enabled. Column `AFL (Hari)` remains present in data models and exports with value 0 until clarified.
4. **Export Fidelity:** Export produces two file formats: modern styled `.xlsx` (via ExcelJS, primary) and legacy BIFF8 `.xls` (via SheetJS, legacy compatibility).
5. **UI Language & Localization:** UI copy is in clean Bahasa Indonesia matching standard Indonesian labor and attendance terminology (*Masuk*, *Keluar*, *Terlambat*, *Pulang Awal*, *Menunggu ACC*). UI strings are consolidated into a centralized dictionary file (`src/lib/i18n/id.ts`) for clean future i18n support.

---

## 2. Decisive Questions for Approval

1. **Authentication Library Choice:** Do you prefer **Better Auth** (modern, lightweight, TypeScript-first, native two-factor/argon2 support) or **Auth.js / NextAuth v5**? *(We recommend Better Auth for cleaner Prisma integration and predictable Node runtime session handling in Docker).*
2. **Device Server Exposure:** In production, the `/iclock/*` endpoints must run over plain HTTP because legacy ZKTeco terminals often lack modern TLS certificate capabilities. Do you plan to map a dedicated subdomain (e.g., `adms.yourdomain.com`) routed via Caddy without HTTPS redirection, or a separate dedicated port (e.g., `:8080`)?
3. **Reference Target Clarification on `AFL (Hari)`:** The sample report features a column titled `AFL (Hari)` (which is 0 for all employees in `StandardReport.xls`). Does AFL stand for "Authorized Flexible Leave" / "Alpha" or another specific internal status at your company? *(Currently kept at 0).*

---

## 3. Milestone Breakdown and Phased Execution

### Milestone M0: Foundations, Architecture, and App Shell (Current)
* [x] **Task M0.1:** Section 0 execution: AGENTS.md rules loaded, announce antislop mode, inspect `reference/1_StandardReport.xls` with script.
* [x] **Task M0.2:** Produce `docs/export-spec.md` with complete sheet layouts and column matrices.
* [x] **Task M0.3:** Generate `DESIGN.md` following antislop-ui guidelines; run `contrast-check.py` on all color pairs; generate `docs/design-decisions.md`.
* [x] **Task M0.4:** Write comprehensive `docs/PLAN.md` and initial `docs/PROGRESS.md`.
* [ ] **Task M0.5 (Awaiting Approval):** Scaffold Next.js project inside workspace root (`npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`).
* [ ] **Task M0.6:** Setup Docker development infrastructure (`docker-compose.yml` with Postgres 16).
* [ ] **Task M0.7:** Design and deploy Prisma schema with migrations covering User, Device, DeviceRawRequest, Punch, Employee, Shift, Schedule, AttendanceDay, AuditLog.
* [ ] **Task M0.8:** Implement authentication, password hashing (argon2id), secure session cookies, and RBAC (`ADMIN`, `HR`, `VIEWER`).
* [ ] **Task M0.9:** Construct ergonomic App Shell with collapsible navigation, mobile bottom sheet, theme toggle, and keyboard accessibility.
* [ ] **Task M0.10:** Deliver M0 Delivery Gate report (`docs/delivery-gate-M0.md`), run tests, verify R-02 and R-25, commit to git, stop for user "continue".

### Milestone M1: ADMS Capture Mode, Raw Telemetry & Simulator
* Route handlers for `/iclock/cdata`, `/iclock/getrequest`, `/iclock/devicecmd` logging to `DeviceRawRequest`.
* Device registration queue (`PENDING_DEVICE`) and device approval UI.
* `scripts/simulate-device.ts` simulating handshakes and punch uploads from test fixtures.

### Milestone M2: Parser, Ingestion & Pending-Enrollment Queue
* Resilient tab-separated parser with error isolation (`IngestError`).
* Idempotent punch ingestion transactions (`unique(deviceId, pin, punchTime)`).
* "Menunggu ACC" employee approval queue with merge and history backfill.

### Milestone M3: Shifts, Schedules & Pure Calculation Engine
* Shift configuration (default shift 1: 09:00 - 18:00) and monthly schedule templates.
* Pure deterministic `computeAttendanceDay` engine.
* Golden test script `scripts/import-reference.ts` verifying accuracy against `reference/1_StandardReport.xls` with mismatch table.

### Milestone M4: Live Board (SSE) & Daily Analytics
* Postgres LISTEN/NOTIFY pipeline with SSE streaming on `/api/live/stream`.
* Today's live count cards, real-time tap feed, SSE connection status indicator, and device health strip.
* Daily statistics dashboard with department breakdowns and accessible charts.

### Milestone M5: Employee Management & Attendance Records
* Employee roster, search, department filtering, detailed monthly attendance calendar.
* Attendance records ledger with filterable flags, punch drawer, and audited manual adjustments.

### Milestone M6: Reports & Dual-Engine Excel Export
* Export modal with period, department, and employee selection.
* ExcelJS (XLSX) and SheetJS (BIFF8 XLS) dual generator matching `reference/1_StandardReport.xls` layout.
* On-screen report preview and export verification tests.

### Milestone M7: Hardening, Security, Accessibility & Production Docker
* Security audit (Zod validation, rate limiting, UU PDP compliance check).
* Full accessibility audit with `contrast-check.py` and mobile responsiveness pass at 375px.
* Production multi-stage `Dockerfile`, Caddy configuration, backup scripts, and deployment README.

### Milestone M8: Comment Hygiene & Final Delivery Gate
* Clean up comments with `antislop-code` (zero logic alterations).
* Final Delivery Gate run across all criteria with measured evidence.
