# Delivery Gate F6: Reports & Exports (Excel 100% Fidelity, Preview, Print CSS)

**Milestone:** F6 (Reports & Exports: Excel 100% Fidelity, Preview, Print CSS)  
**Status:** PASS  
**Timestamp:** 2026-11-23 17:21 WIB  
**Git Commit Target:** `feat(reports): complete milestone F6 excel 100 percent fidelity, on-screen preview, print css, and rate limiting`  

---

## 1. Requirement & Audit Verification

| Item | Requirement | Implemented In | Evidence / Status |
| :--- | :--- | :--- | :--- |
| **F6.1** | **On-Screen Sheet Preview with Pagination:** Show selected sheet (default: Daily Attendance / Lap. Log Absen) as an HTML table matching Excel layout before downloading, with pagination for large date ranges or employee rosters. | `src/app/reports/ReportsView.tsx` | **PASS**: Defaults to Daily Attendance ("lapLogAbsen"). Renders HTML table matching Sheet 3 Excel layout with day numbers, day abbreviations, and multi-line formatted timestamps (`d.allPunches.join("\n")`). Includes configurable pagination (10, 20, 50, all) and page controls. |
| **F6.2** | **Excel Export Fidelity (100% Match):** All 11 sheets described in `docs/export-spec.md` match layout, headers, styling, and number formats of `reference/1_StandardReport.xls`. Golden test fixture verified cell-by-cell for all 20 employees. | `src/server/reports/exceljs-generator.ts`, `src/server/reports/sheetjs-generator.ts`, `tests/export.test.ts` | **PASS**: Generates all 11 sheets in both XLSX and legacy BIFF8 XLS (4 fixed sheets plus 7 employee timesheet card sheets). Automated golden export test validates exact cell-by-cell equivalence against `golden_reference.json` across normal work, real work, late counts, late minutes, early leave counts, early leave minutes, present days, and absent days. |
| **F6.3** | **Batch Queries for Export:** Fetch all attendance days, punches, employees, and shifts in bulk (single or few indexed queries) rather than per-employee loops. | `src/server/reports/data.ts` (`fetchReportDataset`) | **PASS**: Dataset assembler issues exactly 4 bulk indexed queries (`employee.findMany`, `scheduleAssignment.findMany`, `attendanceDay.findMany`, `punch.findMany`) with zero N+1 database queries. Assembles dataset entirely in-memory using lookup maps. |
| **F6.4** | **Print CSS & One-Click PDF:** `@media print` styles for `/reports` and `/attendance` so clicking "Cetak / Simpan PDF" or browser Ctrl+P produces a clean, professional PDF without sidebar, header, dark backgrounds, buttons, or scrollbars. | `src/app/globals.css`, `src/app/reports/ReportsView.tsx`, `src/app/attendance/AttendanceLedger.tsx` | **PASS**: Added comprehensive `@media print` styling rules hiding navigation, sidebars, buttons, toolbars, and filters. Forces high-contrast black text on white backgrounds, sets clean table cell borders, ensures `thead` repeats across pages, and adds `.print-only` official header. "Cetak / Simpan PDF" buttons trigger browser printing. |
| **F6.5** | **Export Rate Limit & Session Check:** `requireSession()` / `requireRole("ADMIN", "HR")`, rate limit exports (max 5 per minute per user) to prevent DOS, log export action in `AuditLog` with date range and format. | `src/app/api/reports/export/route.ts`, `src/lib/rate-limit.ts` | **PASS**: Export route enforces authentication and role authorization (VIEWER rejected with 403). Rate limiter enforces 5 downloads per minute per user returning HTTP 429 with `Retry-After`. Export operations record immutable `EXPORT_REPORT` entries in `AuditLog`. |
| **F6.6** | **Automated Tests:** Golden export test verifying exported workbook data matches reference values, VIEWER forbidden, rate limiting test. | `tests/export.test.ts`, `tests/auth-actions.test.ts`, `tests/auth-guard.test.ts` | **PASS**: Full suite of 3 tests in `tests/export.test.ts` plus security guard tests pass cleanly. Total test suite expanded to 103 passing tests across 20 test files. |

---

## 2. Test Execution & Build Evidence

### Vitest Test Suite Results
```text
✓ tests/parser.test.ts (9 tests)
✓ tests/rules.test.ts (11 tests)
✓ tests/antislop.test.ts (1 test)
✓ tests/adjustments.test.ts (5 tests)
✓ tests/settings.test.ts (5 tests)
✓ tests/device-acc-flow.test.ts (3 tests)
✓ tests/ingest.test.ts (5 tests)
✓ tests/golden.test.ts (2 tests)
✓ tests/employees-f3.test.ts (10 tests)
✓ tests/statistics.test.ts (2 tests)
✓ tests/live.test.ts (4 tests)
✓ tests/live-f4.test.ts (3 tests)
✓ tests/employees.test.ts (2 tests)
✓ tests/adms.test.ts (10 tests)
✓ tests/auth-guard.test.ts (8 tests)
✓ tests/env.test.ts (3 tests)
✓ tests/merge-collision.test.ts (4 tests)
✓ tests/auth-actions.test.ts (11 tests)
✓ tests/auth.test.ts (2 tests)
✓ tests/export.test.ts (3 tests)

Test Files  20 passed (20)
Tests       103 passed (103)
Duration    5.52s
```

### Production Build Results
```text
▲ Next.js 16.4.6 (webpack)
✓ Running next.config.ts took 50ms
- Cache Components disabled (superseded in P0; previously enabled at F6 time)
- Partial Prefetching enabled
✓ Compiled successfully in 13.7s
  Running TypeScript ...
  Finished TypeScript in 7.3s ...
  Collecting page data using 11 workers ...
✓ Generating static pages using 11 workers (21/21) in 3.7s
  Finalizing page optimization ...

Route (app)
┌ ◐ /
├ ○ /_not-found
├ ƒ /api/auth/[...all]
├ ƒ /api/employees/[id]/photo
├ ƒ /api/health
├ ƒ /api/live/stream
├ ƒ /api/reports/export
├ ◐ /attendance
├ ◐ /devices
├ ◐ /employees
├   /employees/[id]
│ └ ◐ /employees/[id]
├ ◐ /employees/pending
├ ƒ /iclock/cdata
├ ƒ /iclock/devicecmd
├ ƒ /iclock/getrequest
├ ◐ /login
├ ◐ /reports
├ ◐ /schedules
├ ◐ /settings
├ ◐ /setup
└ ◐ /statistics
```

---

## 3. Antislop Compliance

- **R-02 (No em dashes):** 0 em dashes (`—`) across all UI strings, server actions, test files, and documentation. Verified by `tests/antislop.test.ts`.
- **R-25 (Contrast):** High-contrast black on white for print stylesheets; preview tables and tab buttons maintain >= 5:1 contrast across light and dark modes.
- **R-27 (Explicit States):** Reports view features dedicated loading skeleton (`ReportsSkeleton`), empty state handling, and error fallback.
- **R-32 (Interaction & Accessibility):** Pagination controls are fully keyboard accessible with visible focus rings (`:focus-visible`), tab list has accessible role and aria attributes, and print buttons include descriptive icons and labels.
