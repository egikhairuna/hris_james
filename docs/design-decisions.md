# Design Decisions Log

> **Rule R-31:** Every major visual, layout, type, and component decision must have a written one-line reason. If the reason cannot be written in one line, the decision is not valid and must be revisited.

---

## 1. Palette & Theme Decisions
* **Decision (Light surface `#F8FAFC` & card `#FFFFFF`):** High contrast neutral foundation suited for daytime administrative office use without visual fatigue.
* **Decision (Dark surface `#0B0F17` & card `#131B2A`):** Deep slate tone preventing glare while preserving 16+:1 text contrast ratios for dim environments.
* **Decision (Brand Core `#1E3A8A` / `#38BDF8`):** Authoritative slate navy communicating stability and official record integrity.
* **Decision (Status Accents Emerald `#047857`, Amber `#B45309`, Rose `#BE123C`):** Strict semantic association with time status (ontime, late/early, absent) with verified >= 5:1 contrast against white surfaces.

## 2. Typography Decisions
* **Decision (Primary Typeface `Inter`):** Native OpenType tabular numerals (`tabular-nums`) keep multi-digit times, dates, and PINs aligned without horizontal jitter.
* **Decision (Monospace `JetBrains Mono` / `ui-monospace`):** Reserved exclusively for raw ADMS device payloads and network telemetry to clearly separate raw machine bytes from human data.
* **Decision (Type Scale `text-xs` to `text-lg`):** Compact administrative scale maximizing scanability in dense attendance matrices without unnecessary page-length ballooning.

## 3. Layout & Structure Decisions
* **Decision (Navigation Shell):** Collapsible sidebar on desktop with icon+label groupings and bottom-sheet drawer on mobile to protect the 44px minimum tap target.
* **Decision (Live Board Layout):** Primary focal point is today's punch ledger and pending device warnings; top stat counts reflect real database counts only.
* **Decision (Table Architecture):** Horizontally scrollable container with sticky first columns (PIN and Name) to guarantee readability on mobile viewports (375px) without breaking page container bounds.

## 4. Component & Motion Decisions
* **Decision (Dials ENERGY 1 / RHYTHM 1 / MOTION 1):** Utility-first admin tool requires predictable rhythm, zero decorative motion, and calm, un-distracted focus.
* **Decision (Real-time Tap Ingestion Motion):** 200ms opacity fade for incoming punches gives subtle visual confirmation without disrupting table scanning.
* **Decision (Border Radius `rounded-md` 6px):** Deliberate structured radius provides modern polish while strictly avoiding toy-like pill shapes across inputs and cards.

## 5. ADMS Protocol & Telemetry Decisions (Milestone M1)
* **Decision (Biometric Payload Discard):** Biometric tables (FP/FACE/BIOPHOTO) are acknowledged with 200 OK and discarded to strictly comply with Indonesian personal data protection law (UU PDP).
* **Decision (Resilient Capture Architecture):** ADMS capture service persists raw telemetry and falls back gracefully to protocol acknowledgments on DB transient failures so physical terminals never hang.
* **Decision (PPR Streaming with Suspense):** Device registry and telemetry streams are wrapped in Suspense boundaries with loading skeletons to enable instant static shell delivery under Partial Prerendering.
* **Decision (Monospace Telemetry Inspector):** Telemetry inspector formats query params, headers, and raw payload text in structured monospace blocks with expandable accordions for immediate debugging.

## 6. Parsing & Ingestion Pipeline Decisions (Milestone M2)
* **Decision (Line-by-Line Error Isolation):** Corrupted lines in ADMS payloads are captured into IngestError without rejecting valid punches in the same batch.
* **Decision (Composite Deduplication Key):** Constraint unique(deviceId, pin, punchTime) combined with a 60-second duplicate tap window guarantees idempotent ingestion across terminal resends.
* **Decision (Automatic Pending Enrollment):** Unregistered PINs are enrolled with status PENDING so unverified taps never pollute official attendance records before HR approval.
* **Decision (Historical Punch Backfill):** Approving or merging a pending employee triggers an immediate punch rollup to create initial AttendanceDay records.

## 7. Attendance Rules & Calculation Engine Decisions (Milestone M3)
* **Decision (Pure Deterministic Calculation):** computeAttendanceDay is implemented as a pure function with zero database side-effects, enabling instant replay and testing.
* **Decision (Shift Midpoint Classification):** Single punch days are partitioned at the shift midpoint (13:30) as Masuk without Keluar or Keluar without Masuk, matching physical device firmware.
* **Decision (Real Work Derivation):** Real work duration is computed as Normal Work minus Total Exception Minutes (Late + Early Leave + Absent), matching the reference report across all 20 employees.
* **Decision (Manual Overtime Restriction):** Overtime is default OFF matching the sample report where late punches show 0:00 overtime without an approved manual record.
* **Decision (Matrix Weekday Notation):** Monthly schedule grid reproduces exact Indonesian day abbreviations (SIL, RAB, KAM, JUM, SAB, MIN, SEN) matching Sheet 1 of the standard report.

## 8. Live Board & Daily Statistics Decisions (Milestone M4)
* **Decision (Circular Buffer Replay for SSE):** An in-memory circular buffer of 100 events allows EventSource clients to resume with Last-Event-ID without missing punches during network blips.
* **Decision (SSE Automatic Polling Fallback):** Client automatically falls back to interval polling if EventSource encounters repeated reconnection failures, ensuring high availability.
* **Decision (Clock Drift Threshold):** Machine time divergence exceeding 5 minutes relative to server time triggers an explicit warning badge to prevent inaccurate punch attribution.
* **Decision (Pure Accessible SVG Trend Chart):** Attendance trend chart is implemented in pure responsive SVG with ARIA description and screen-reader data table to guarantee accessibility in both themes without heavy charting libraries.
* **Decision (Request-time Rendering via connection()):** Live board and daily stats data loaders invoke await connection() to dynamically fetch real-time database state during Next.js 16 Partial Prerendering.

## 9. Employees, Attendance Records & Audit Log Decisions (Milestone M5)
* **Decision (Employee Directory Card Grid R-14 Exception):** Cards provide rapid visual identification of staff members via photo avatars and today's live presence chip, fulfilling direct operational requirements for floor managers.
* **Decision (Employee-PIN Punch Aggregation via groupBy):** Rather than creating artificial foreign keys between mutable employee records and raw immutable device punches, punches are aggregated dynamically by PIN, keeping physical telemetry decoupled from HR profile edits.
* **Decision (Multi-Day Calendar Tabulation on Detail View):** The employee detail view tabulates all days of the month with Indonesian weekday codes (SIL, RAB, KAM, etc.) and attendance flags, mirroring the employee's physical report card (Kartu Laporan).
* **Decision (Mandatory Operational Reason for Adjustments):** Any manual modification to firstIn, lastOut, or status requires a validated reason (min. 5 chars) written to both Adjustment and AuditLog tables per R-26 / R-31.
* **Decision (PPR Streaming Shell for Dynamic Route /employees/[id]):** Wrapped the dynamic employee profile view in Suspense to satisfy Next.js 16 Partial Prerendering while streaming personalized calendar data.
* **Decision (Audit Trail Immutability):** Adjusted attendance records retain both the original device timestamps in raw punches and the adjusted values in AttendanceDay flagged with MANUAL_ADJUSTED.

## 10. Reports & Excel Export Decisions (Milestone M6)
* **Decision (Dual-Format Architecture ExcelJS and SheetJS):** Modern ExcelJS delivers styled XLSX with fills, fonts, and freezes; official SheetJS tarball generates binary BIFF8 XLS to ensure 100% legacy compatibility with hardware vendor software.
* **Decision (Direct AttendanceDay Derivation for Report Totals):** Every cell in Stat. Absen, Exception Stat., and Kartu Laporan queries AttendanceDay records directly, guaranteeing mathematical congruence between on-screen views and downloaded spreadsheets.
* **Decision (366-Day Date Range Cap):** Limits maximum export period to 366 days to prevent Node runtime heap memory exhaustion during workbook compilation.
* **Decision (Streamed File Delivery with Audit Attribution):** Report downloads are streamed directly via HTTP route handler with content-disposition and recorded in AuditLog table with user, format, date range, and record counts.
* **Decision (Multi-Tab On-Screen Preview):** A client-side tabbed layout renders identical tabular data across all 5 sheets (Jadwal Info, Stat. Absen, Lap. Log Absen, Exception Stat., Kartu Laporan) before downloading.

## 11. Hardening, Settings & Deployment Decisions (Milestone M7)
* **Decision (Unified Settings & Audit Storage):** Stored system-level configurations (timezone, grace period, duplicate window, overtime toggle) in dedicated `Setting` key-value table and logged every update to `AuditLog`.
* **Decision (Argon2id Hash for User Creation):** Utilized `@node-rs/argon2` for password hashing to enforce cryptographic resilience against GPU brute-force attacks while preserving compatibility with Better Auth.
* **Decision (Non-Root Multi-Stage Dockerfile):** Isolated build dependencies in builder stage and copied Next.js standalone output to a minimal Alpine runner running under unprivileged user `nextjs` (UID 1001) for container security.
* **Decision (Reverse Proxy with Caddy & Dedicated SSE Streaming):** Configured Caddy with `flush_interval -1` to guarantee unbuffered low-latency Server-Sent Events delivery on `/api/live/stream` while managing TLS certificates.
* **Decision (Automated Nightly Backup Service with 30-Day Retention):** Embedded a lightweight PostgreSQL client cron container running `pg_dump` with gzip compression at 02:00 WIB and automated cleanup of snapshots older than 30 days.
* **Decision (Color Contrast Ratio Elevation > 5:1 across All Themes):** Tuned amber, rose, and sky tokens in `globals.css` ensuring all status badges exceed 5:1 contrast against their backgrounds in both light and dark modes per R-25.

## 12. Code Comment Hygiene & Delivery Gate (Milestone M8)
* **Decision (Strict Scope Guardrail on Code Comments):** Performed antislop-code cleanup targeting comments exclusively (130 decorative separators and obvious labels removed across 19 files) with 0 modifications to executable logic, imports, control flow, or algorithms.
* **Decision (Preservation of Architecture, Legal & Constraint Notes):** Retained critical non-obvious notes including UU PDP biometric privacy requirements, shift midpoint 13:30 threshold rationale, real work duration formula derivation, and Next.js 16 Partial Prerendering Suspense workarounds.
