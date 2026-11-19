You are building "Absensi", a real-time attendance web app for a small company (about 20 employees, one department today, multiple departments and multiple devices later). Work as a senior full-stack engineer. Work in milestones, and STOP at the end of each milestone to report and wait for my "continue".

############################################
0. BEFORE ANY CODE: ANTI SLOP + PLAN
############################################
- Read AGENTS.md and load the antislop core rules, then load all five skills when their domain applies: antislop-ui, antislop-copywriting, antislop-human, antislop-layoutmobile, antislop-code.
- Announce: "antislop active: during (session override)". Say "During" for antislop.
- DESIGN.md (R-37): check the repo root first. If it exists, read it and follow it. If it is missing, generate it yourself using the antislop-ui skill (https://antislop.ai.id/docs/skill-ui), as the "agent generates direction" path:
  1. Warn me in one line that model-generated taste tends toward generic defaults, then do it anyway.
  2. Ask at most one decisive question (for example the mood or light vs dark), otherwise decide.
  3. Write DESIGN.md with: mood, palette (two or three core colors plus one deliberate accent, R-29), typography with reasons (R-06), light/dark decision (R-21), ENERGY / RHYTHM / MOTION dials (a calm admin tool, so start from 1 / 1 / 1 and justify any change), one identity motif that passes the swap-logo Purpose Test, and a "Do not" list.
  4. Run the antislop-ui checks on the direction itself (the "App & Dashboard" tells: default dashboard shell, scaffold sidebar, invented stat cards, filler activity feeds; plus Visual & Color and Decorative Elements), reporting findings as Tell / Why / Fix with rule numbers.
  5. Run contrast-check.py (antislop-human) on every proposed text/background pair, light and dark, and record the real ratios in DESIGN.md.
  6. Show me DESIGN.md and STOP for approval. Do not write any UI code until I approve it. After approval, declare the one-line Design Read ("dial ENERGY x / RHYTHM y / MOTION z") before UI code.
  Do not invent a logo or avatars (R-23); use a text wordmark placeholder and ask me.
- Read reference/StandardReport.xls with a script (not by guessing) and confirm your understanding of its structure (section 6) before designing the export.
- Produce an implementation plan and task list first. Ask me at most 3 decisive questions if something blocks you; otherwise choose the most reasonable default and list it under "Assumptions" in the plan.
- Anti Slop rules that matter most here, treat them as hard constraints:
  R-02 no em dashes in UI text or prose you write.
  R-03 / layoutmobile: works at 375px, no horizontal overflow, tap targets at least 44px, tables reflow or scroll inside their own container.
  R-14 / antislop-ui "App & Dashboard": no default dashboard shell, no scaffold sidebar, no identical stat-card grid, no filler activity feed. Navigation and layout must come from the real tasks in section 4.
  R-17 / R-38 / C-5: never invent statistics, names, or numbers. Everything shown comes from the database. Dev data must be clearly labeled [REAL DATA] or [SIMULATED].
  R-23: confirm with me before creating a logo, avatars, or navigation structure beyond what is specified here.
  R-25 / antislop-human: run contrast-check.py for every text/background pair in both themes and report the ratios. Do not eyeball contrast.
  R-26 / R-27: no dead buttons. Every data view has real Empty, Loading, and Error states.
  R-32 / R-39: full keyboard operation, visible focus, semantic controls, accessible names, reduced-motion support, landmarks, lang attribute, page titles.
  R-33: edit source files properly. Never add features through string-replacement scripts.
  R-31: one-line written reason for each major color, layout, type, and component decision (put them in docs/design-decisions.md).
  R-35: before finishing a milestone, build and run the project, check the console, and click every control on desktop and mobile.

############################################
1. STACK AND CONSTRAINTS
############################################
- Scaffold with the latest Next.js: `npx create-next-app@latest absensi --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm` (adjust flags to the current CLI; accept its defaults for the latest stable Next.js, React, and Tailwind versions, and do not pin old versions from memory; check the installed versions with `npm ls next react tailwindcss` and read the current Next.js docs for anything that changed, such as async request APIs, route handler caching, and middleware/proxy conventions). Initialize inside the existing project folder if it already contains reference/ and the Anti Slop files, without overwriting them.
- Next.js (latest stable, App Router), TypeScript strict, Tailwind CSS (latest). Node runtime route handlers where needed. Self-hosted in Docker on a VPS (NOT Vercel/serverless: we need long-lived SSE connections and a plain-HTTP device endpoint).
- PostgreSQL + Prisma (migrations committed). Use timestamptz everywhere. IDs: cuid or uuid.
- Validation with Zod at every boundary (forms, route handlers, ADMS payloads).
- Auth: use a maintained library (Better Auth or Auth.js), password hashing with argon2id, secure httpOnly cookies, CSRF protection for mutations. Do not hand-roll sessions. Roles: ADMIN, HR (manage employees, schedules, approve, export), VIEWER (read-only dashboards and reports).
- No Redis/queue in v1. Keep infrastructure to: app + postgres + reverse proxy. Realtime via Server-Sent Events fed by Postgres LISTEN/NOTIFY (works across restarts and, later, multiple app instances).
- UI language: Bahasa Indonesia (use the same terms as the sample report: Terlambat, Pulang Awal, Absen, Lembur, Departemen, Masuk, Keluar). Code, identifiers, comments, commit messages: English. Put all UI strings in one dictionary file so English can be added later.
- Timezone: store UTC, compute the business date in a configurable app timezone (default Asia/Jakarta, WIB, UTC+7). Never use the server's local timezone.
- Privacy: this is employee personal data (Indonesia, UU PDP). Do NOT store fingerprint/face templates. If the device uploads biometric tables (FP/FACE/BIOPHOTO), acknowledge them with the correct response and discard the payload. Log access to exports and personal data in an audit log.
- Env config via .env with a validated schema (fail fast at boot). Provide .env.example. Never commit secrets or reference/StandardReport.xls (it contains real employee data; add `reference/` to .gitignore).

############################################
2. HOW THE DEVICE WORKS (ADMS / PUSH)
############################################
The device is a ZKTeco-compatible fingerprint terminal with ADMS (cloud push). It will be wired by LAN cable to the internet and it INITIATES outbound HTTP requests to our server (so no port forwarding is needed on the office side). Its "Cloud Server Setting" will point to our server address and port.

Operating procedure I will follow:
  1) I enroll employees and fingerprints directly on the device.
  2) The device pushes data to the web app.
  3) New people appear in the web app as "Menunggu ACC" (pending). I approve them (set name, department, schedule). Only then do they count in reports.
  4) Every tap afterwards appears in the web app in real time as check in / check out, and daily stats update live.

Implement the device-facing endpoints exactly at these paths (they are fixed by the protocol, so they must not live under /api):
  GET  /iclock/cdata       (handshake/options; query: SN, options, pushver, language ...)
  POST /iclock/cdata       (data upload; query: SN, table=ATTLOG | OPERLOG | USERINFO | FP ..., Stamp; body: tab-separated text lines)
  GET  /iclock/getrequest  (device polls for server commands; query: SN)
  POST /iclock/devicecmd   (device reports command results)
Responses are plain text (text/plain), not JSON. Expected shapes, which you MUST VERIFY against real captured traffic and not assume:
  - handshake reply starting with "GET OPTION FROM: <SN>" followed by key=value lines (Stamp values, ErrorDelay, Delay, TransInterval, TransFlag, Realtime=1, Encrypt=0, TimeZone if supported).
  - ATTLOG body lines: PIN <TAB> "YYYY-MM-DD HH:MM:SS" <TAB> status <TAB> verify <TAB> workcode ... ; reply "OK".
  - getrequest with no pending command: reply "OK".
  - devicecmd: reply "OK".
Because I could not verify the exact protocol from public documentation, build in this order:
  a) CAPTURE MODE FIRST: route handlers that store every raw request (method, path, query, headers, raw body, source IP, timestamp) in a `device_raw_request` table (retain 14 days, size-capped) and reply with a safe minimal response. I will point the real device at it and you will refine the parser from the real captured lines. Put sanitized real samples into `tests/fixtures/adms/`.
  b) Keep all protocol knowledge inside `src/server/adms/` (parser, responder, command builder) behind a small interface so it can be corrected without touching the rest of the app.
  c) Provide `scripts/simulate-device.ts` that replays fixture requests (handshake, ATTLOG batch, USERINFO, duplicate lines, bad lines) against localhost, so the whole pipeline can be developed and tested without the physical device.
Device security (the protocol has no real auth, so layer defenses):
  - Unknown serial numbers are auto-registered as status PENDING_DEVICE. Their punches are stored but not processed until I approve the device in the UI.
  - Body size limit (e.g. 1 MB), rate limit per SN/IP, strict line-by-line parsing: one bad line never rejects the batch, it is logged to `ingest_error`.
  - Never build SQL from payload text (Prisma parameters only).
  - Deployment: serve /iclock/* on its own plain-HTTP host/port (e.g. adms.example.com) because many terminals cannot speak TLS or validate modern certificates. Serve the actual web app only over HTTPS on another host. In the Caddy/Nginx config, make sure the device host is NOT force-redirected to HTTPS (with Caddy use the explicit `http://` site address), and only /iclock/* is exposed on it.
Ingestion rules:
  - Idempotent: unique key (device_id, pin, punch_time). Devices resend batches, so reprocessing must never double count.
  - Device timestamps have no timezone: interpret them in the device's configured timezone (default app timezone). Store both punch_time (UTC) and received_at. Show a "clock drift" warning on the device page when |received_at - punch_time| for fresh punches exceeds 5 minutes.
  - Ignore the device's own check-in/check-out status code for business logic (people do not press F1/F2). Derive in/out from the punch sequence (section 5).
  - Collapse duplicate taps of the same PIN within a configurable window (default 1 minute).
  - Process the ingest in one transaction, then `NOTIFY` a channel so the SSE stream can push updates.
  - Unknown PIN (not an ACTIVE employee): upsert into the pending-enrollment queue with the name if the device sent USERINFO/OPERLOG user data; keep its punches so approval can backfill history.
  - Command queue: a `device_command` table so the server can answer /iclock/getrequest. v1 needs only one command: "request user list from device" (so a device that already holds users can announce them). Verify the exact command syntax from real traffic or the official PUSH SDK protocol document before using it. Do not guess it.

############################################
3. DATA MODEL (Prisma; refine, but keep these concepts)
############################################
User(auth) | Device(sn unique, name, status PENDING|ACTIVE|DISABLED, timezone, lastSeenAt, lastIp, lastStamp, firmware/pushver) | DeviceRawRequest | IngestError | Punch(deviceId, pin, punchTime, receivedAt, rawStatus, rawVerify, rawLine, unique(deviceId,pin,punchTime)) | Department | Employee(pin unique as STRING, name, departmentId, status PENDING|ACTIVE|INACTIVE, joinedAt, leftAt, notes) | Shift(code, name, startTime, endTime, crossesMidnight, workMinutes, graceMinutes, color) | ScheduleAssignment(employeeId, date, shiftId OR specialCode) | SchedulePattern (weekly template so I do not set 30 cells by hand) | SpecialDayType(code: 25 Cuti, 26 Keluar, plus Izin, Sakit; empty = Libur) | Holiday | Adjustment(employeeId, date, field, oldValue, newValue, reason, createdBy) | AttendanceDay(employeeId, date, shiftSnapshot, firstIn, lastOut, lateMin, earlyLeaveMin, absentMin, workedMin, overtimeMin, status, flags, unique(employeeId,date)) | AuditLog | Setting (appTimezone, dedupWindowSeconds, defaultGraceMinutes, overtime rules on/off, etc.).
- PIN is a string (leading zeros, up to 9 digits seen in the sample, e.g. 22090011).
- `AttendanceDay` is a derived table rebuilt by one pure, deterministic function `computeAttendanceDay(punches, shift, adjustments, settings)`. It is recomputed for the affected employee-days on every ingest, every schedule change, every approval (backfill), and every rule change. Reports read from it. Adjustments overlay computed values and are always audited with a reason.
- Add indexes for (punchTime), (pin, punchTime), (employeeId, date), (departmentId, date).

############################################
4. FEATURES (build only these; label anything else "Coming soon" per R-26)
############################################
4.1 Live board (home page, real time via SSE)
  - Today's counts from real data: sudah masuk, belum masuk, terlambat, sudah pulang, belum terjadwal/libur.
  - Live tap feed (name, time, masuk/keluar, device) that updates without refresh; new taps animate in subtly (respect MOTION dial and reduced-motion).
  - Connection state indicator (live / reconnecting / offline), with SSE resume (Last-Event-ID) and a polling fallback.
  - Device health strip: each device online/offline (last seen), last punch, clock drift warning.
4.2 Daily statistics (date picker, default today)
  - Attendance rate, late count and average late minutes, early-leave count, absent list, incomplete-punch list (needs attention), breakdown by department, top late employees for the selected range, 30-day trend chart. Use the dataviz skill if available; charts must be accessible and work in both themes.
4.3 Employees
  - List with search, department filter, status filter, pagination. Detail page with schedule, monthly calendar of attendance, adjustments history.
  - Pending ACC queue ("Menunggu ACC"): shows PIN, name from device (if any), first/last seen, number of stored punches. Actions: Approve (name, department, schedule pattern, join date), Merge into existing employee (when a PIN was re-enrolled), Ignore. Bulk approve. Approval backfills AttendanceDay from stored punches.
  - No fingerprint management in the web app (done on the device).
4.4 Schedule
  - Shifts CRUD. Default seed shift matching the sample: code 1, 09:00 to 18:00 (540 minutes).
  - Weekly patterns and a per-month grid (employees x days) like the "Jadwal Info" sheet, special day codes 25 Cuti and 26 Keluar, empty = Libur. Holiday calendar.
4.5 Attendance records
  - Per employee-day table with filters, showing first in, last out, late, early leave, absent minutes, worked time, flags. Raw punches viewable per row. Manual adjustment with mandatory reason and audit trail.
4.6 Reports and export (section 6)
4.7 Devices
  - List, approve pending devices, rename, timezone, last seen, raw request viewer (for debugging), ingest errors, "request user list" command.
4.8 Settings
  - App timezone, grace minutes, duplicate window, overtime on/off, user management and roles, audit log viewer.

############################################
5. ATTENDANCE RULES (derived from the sample; verify against it)
############################################
All values are minutes; the shift in the sample is 09:00 to 18:00 (540 min), no grace, no break deduction.
- Masuk (in) = first valid punch of the business day; Keluar (out) = last valid punch of the day, only if it is at least the duplicate window after the first.
- lateMin = max(0, masuk - shiftStart). Example: 09:59 gives 59, 11:41 gives 161. A day counts once in "Terlambat (Kali)" when lateMin > 0.
- earlyLeaveMin = max(0, shiftEnd - keluar). Example: 16:25 gives 95. Counts once in "Pulang Awal (Kali)".
- Both can occur on the same day (sample: Exception sheet rows).
- No punches on a scheduled day: absentMin = 540, status ABSENT. (In the sample every day including Sat/Sun is scheduled with shift 1, so weekends show as absent. Respect the schedule: empty schedule = Libur, not absent.)
- Single punch classification (matches the sample): one punch before the shift midpoint (13:30) is a MASUK with no keluar: lateMin counted, earlyLeaveMin = 0, absentMin = 540 - lateMin (e.g. 12:04 gives late 184, absent 356). One punch after the midpoint is a KELUAR with no masuk: late = 0, early = 0, absentMin = 540 (e.g. a lone 20:47). Flag both as INCOMPLETE for review.
- workedMin = keluar - masuk when both exist (no break deduction in the sample; make break deduction a shift setting, default off).
- Overtime ("Lembur" HariKerja / Libur): the sample shows 0:00 even for 21:00+ checkouts, so overtime must NOT be auto-derived. Default OFF; when enabled it requires an approved overtime record. Keep the columns in the export.
- Support shifts that cross midnight (punches are attributed to the shift start date using a configurable window).
- "Hari Absen" is shown as "scheduled/present" (e.g. 30/21). "Keluar (Hari)" and "AFL (Hari)" columns exist in the sample (both 0); keep the columns. Ask me what AFL means before assigning logic to it, and leave it 0 until I answer.
- Acceptance test (golden): write `scripts/import-reference.ts` that reads the "Lap. Log Absen" sheet of reference/StandardReport.xls, loads those punches (labeled [REAL DATA], dev database only), runs the engine, and compares per employee: late count and minutes, early-leave count and minutes, worked time, present days, and every row of "Exception Stat.". Report any mismatches as a table. Do NOT tweak rules to force a match without telling me; show me the diff and the rule you would change. Example targets from the sample: Marwan Sevanta 22090011: late 9 times / 1031 min, early 12 / 1070 min, worked 148:01, present 21 of 30.

############################################
6. EXPORT (must look like the sample)
############################################
First inspect reference/StandardReport.xls programmatically (all sheets, merged cells, column widths, fonts, fills, borders, number formats, wrap, frozen panes, print setup) and write your findings to docs/export-spec.md before coding. What I found (confirm it):
Sheet 1 "Jadwal Info": title "Laporan Jadwal"; row "Stat. Tgl" + date range "YYYY-MM-DD ~ YYYY-MM-DD"; legend text "Shift Khusus:25-Cuti, 26-Keluar, Null-Libur"; header ID | Nama | Departemen | day numbers 1..N; second header row with Indonesian weekday abbreviations exactly as the sample prints them (SIL RAB KAM JUM SAB MIN SEN: copy the sample's spellings, including SIL); one row per employee with the shift code per day.
Sheet 2 "Stat. Absen": title "Lap. Statistik Absensi"; two-row grouped header: ID | Nama | Departemen | Jam Kerja (Normal, Real) | Terlambat (Kali, Min) | Pulang Awal (Kali, Min) | Lembur (HariKerja, Libur) | Hari Absen (scheduled/present, e.g. 30/21) | Keluar (Hari) | Absen (Hari) | AFL (Hari) | Tambah item bayar (Label, Lembur, Subsidi) | Kurang Bayar (Terlambat/Cuti, AFL, Potong Bayar) | Bayar Real | Catatan. Durations as H:MM text like "148:01". Payroll columns stay present but empty (no payroll in v1).
Sheet 3 "Lap. Log Absen": title "Lap. Detail Absensi"; "Waktu Absen" + range; "Tabulasi" + generated date; day numbers 1..N as columns; per employee a header row (ID:, Nama:, Dept.:) followed by a row with each day's punch times as HH:MM tokens in one wrapped cell (render each punch on its own line inside the cell, in time order).
Sheet 4 "Exception Stat.": title "Exc. Lap. Statistik"; one row per employee per day: ID | Nama | Departemen | Tgl | Timezone I (Masuk, Keluar) | Timezone II (Masuk, Keluar) | Terlambat (Min) | Pulang Awal (Min) | Absen (Min) | Total (Min) | Catatan. Timezone II stays empty in v1.
Sheets 5..N "Kartu Laporan": sheet name = the employee IDs of that sheet joined with "."; three employees per sheet side by side (15-column blocks); per block: Dept., Nama, Tgl, ID, a summary row (Absen (Hari), AFL (Hari), Keluar (Hari), Masuk, Lembur(H) Workday/Holiday, Terlambat (Kali)(Min), Pulang Awal (Kali)(Min)), then a "Lap. Absen" table with rows like "01 SIL" | Timezone I Masuk/Keluar | Timezone II Masuk/Keluar | Lembur Masuk/Keluar, writing "Absen" on absent days.
Requirements:
  - Export dialog: period (default current month), department, employee selection, which sheets to include, and format: XLSX (recommended, via ExcelJS, full styling) and XLS legacy BIFF8 (via SheetJS, bookType "biff8"; if you use SheetJS install it from the official https://cdn.sheetjs.com tarball, not the stale npm "xlsx" package). Layout and numbers must be identical in both; note any styling the XLS writer cannot preserve.
  - Generate on the server (Node runtime), stream the download, and cap the period at 366 days. Name files `Laporan-Absensi_YYYY-MM-DD_YYYY-MM-DD.xlsx`.
  - Numbers must come from AttendanceDay, so on-screen reports and the Excel always agree. Add a test that exports a month and re-reads the file to verify totals.
  - Verify by opening the generated file with LibreOffice headless (convert to PDF or CSV) and by diffing structure against the sample (sheet names, header text, merged ranges).
  - Add an on-screen preview of the same data per report.

############################################
7. QUALITY BAR
############################################
- Tests (Vitest): ADMS parser with fixtures (good, malformed, duplicate, CRLF, trailing blank lines, unknown table), computeAttendanceDay (table-driven: normal, late, early, both, single punch before/after midpoint, no punch, cross midnight, adjustment overlay, holiday, leave), ingest idempotency, approval backfill, export totals. Playwright smoke tests for: login, approve a pending employee, simulated tap appears live on the board, export download. 
- Performance: paginate everything, index for the common queries, SSE sends small JSON deltas not full pages. Hard Gate performance basics from Anti Slop (R-40): explicit media dimensions, no render-blocking scripts, never claim unmeasured scores.
- Observability: structured logs (pino), /api/health (db + last device activity), no secrets or full punch payloads in logs.
- Robustness: if the app is down the device buffers punches and resends; make sure re-sent history never duplicates and appears in correct order. Graceful SSE shutdown.
- Deployment: Dockerfile (multi-stage, non-root, Next standalone output), docker-compose.yml (app, postgres with volume, caddy), prisma migrate deploy on start, nightly pg_dump backup container/script with retention, README with: DNS records, firewall ports, how to point the device (Server Address, Server Port, enable ADMS/cloud server), how to test with the simulator, how to restore a backup.

############################################
8. MILESTONES (stop after each, report, wait for "continue")
############################################
M0  Plan, assumptions, docs/export-spec.md (from inspecting the xls), DESIGN.md generated with antislop-ui and approved by me (stop for approval), docs/design-decisions.md skeleton, create-next-app@latest scaffold, Docker dev setup, Prisma schema + migrations, auth + roles, app shell. 
M1  ADMS capture mode + simulator + device registry/approval + raw request viewer. (Then I connect the real device and you refine fixtures.)
M2  Parser + ingestion + idempotency + pending-enrollment queue + approval/merge/backfill.
M3  Shifts, schedules, holidays, rules engine + golden test against the sample, with the mismatch table.
M4  Live board (SSE) + daily statistics + devices health.
M5  Employees, attendance records, adjustments + audit log.
M6  Reports + XLSX/XLS export matching the sample.
M7  Hardening: security review, accessibility pass (contrast-check.py ratios), 375px/tablet/desktop pass, empty/loading/error states, deployment files, README.
M8  antislop-code comment cleanup (comments only, zero code changes), final Delivery Gate.

############################################
9. DELIVERY GATE (every milestone, and finally)
############################################
Before declaring a milestone done, run and build the project, check the console, click every control on desktop and mobile, then write docs/delivery-gate-M<n>.md with one line per check in this exact style, with measurable evidence (counts, ratios, routes, console error totals):
  R-02 PASS: 0 em dashes across src/ and UI strings
  R-25 PASS: #xxxxxx on #xxxxxx = 7.12:1 (output of contrast-check.py)
  R-26 / R-35 PASS: Live board -> approve -> export clicked on 375px and 1440px, 0 console errors
Cover all four blocks: Hard Gate, Purpose-Gate (with written purpose), Liveliness Read (dial consistency, focal point, whitespace, accent), Craftsmanship (C-1 to C-5 and the 9 Quality Locks). A single FAIL blocks delivery: fix it, re-run, then report. Do not mark anything PASS without evidence.

Begin with section 0 now. Do not write application code before I approve the M0 plan.