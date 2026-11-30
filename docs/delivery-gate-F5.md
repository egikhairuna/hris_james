# Delivery Gate F5: Attendance Ledger, Manual Adjustments, Audit Trail

**Milestone:** F5 (Attendance Ledger, Manual Adjustments, Audit Trail)  
**Status:** PASS  
**Timestamp:** 2026-11-23 17:05 WIB  
**Git Commit Target:** `feat(attendance): complete milestone F5 attendance ledger, manual adjustments with categories, and audit trail`  

---

## 1. Requirement & Audit Verification

| Item | Requirement | Implemented In | Evidence / Status |
| :--- | :--- | :--- | :--- |
| **F5.1** | **Attendance Ledger Date Range & Quick Presets:** Date range (`from` / `to`), quick preset buttons (Hari Ini, 7 Hari Terakhir, Bulan Ini, Bulan Lalu, Sep 2026), single day mode (`from === to`). Defaults to Bulan Ini (1st of month to today, WIB). | `src/app/attendance/page.tsx`, `src/app/attendance/actions.ts`, `src/app/attendance/AttendanceLedger.tsx` | **PASS**: Defaults to current month in Asia/Jakarta (`YYYY-MM-01` to current date). Presets seamlessly update URL search parameters and fetch server records. Single day mode adjusts page subtitle to day view. |
| **F5.2** | **Rich Ledger Rows:** Square thumbnail photo with initials fallback, NIK (`employeeNo`), employee name, date, shift code/name, jam masuk (firstIn), jam pulang (lastOut), terlambat (menit), pulang awal (menit), jam kerja real, status badge. "Disesuaikan" badge with tooltip when adjusted. | `src/app/attendance/AttendanceLedger.tsx`, `src/components/EmployeeAvatar.tsx` | **PASS**: Table displays complete operational fields with responsive styling. Rows with `isAdjusted: true` or `flags: ["MANUAL_ADJUSTED"]` display a badge with tooltip detailing change history. |
| **F5.3** | **Raw Punches Modal:** Read-only dialog per row displaying raw physical taps: time in WIB, direction (MASUK / KELUAR), device name, device SN, and verification method. Accessible modal with focus trap and Escape handler. | `src/app/attendance/AttendanceLedger.tsx`, `src/app/attendance/actions.ts` (`getRawPunchesForDay`) | **PASS**: Clicking "Detail Ketukan" fetches physical punches directly from `Punch` joined with `Device`. Displays empty state if no physical taps exist. Accessible dialog implements focus trapping, Escape key listener, and focus restoration (R-32). |
| **F5.4** | **Manual Adjustment Engine Integration (ADMIN/HR):** Modify check-in, check-out, shift, and status. Enforce minimum 10-character reason and category selection (Koreksi Lupa Tap, Tugas Luar Kantor, Kesalahan Mesin, Izin Khusus, Lainnya). Synthesize punches and recompute `lateMin`, `earlyLeaveMin`, `workedMin`, `absentMin`, and `status` via `computeAttendanceDay`. Persist in `Adjustment` and `AuditLog` with `session.user.id`. | `src/app/attendance/actions.ts` (`createManualAdjustment`), `prisma/schema.prisma` (`category` field) | **PASS**: Server action verifies `session.user.id` (no dummy admin fallbacks). Validates reason length >= 10 and approved categories. Runs pure attendance calculation engine to recalculate all day totals. Records entries in both `Adjustment` and `AuditLog`. |
| **F5.5** | **Audit Penyesuaian Tab:** Tab to view audit log of adjustments: timestamp, employee name, adjusted fields, category, full reason, and operator attribution (user email and role). | `src/app/attendance/AttendanceLedger.tsx` | **PASS**: Accessible tab list toggles between "Catatan Kehadiran" and "Audit Penyesuaian". Audit view presents complete log with operator attribution, change diff tags, and search/date filtering. |
| **F5.6** | **Automated Tests:** Minimum 10-character reason enforcement, category validation, attendance recomputation verification via `computeAttendanceDay`, date range query verification, VIEWER mutation rejection, and UNAUTHORIZED rejection. | `tests/adjustments.test.ts`, `tests/auth-actions.test.ts` | **PASS**: All 5 tests in `adjustments.test.ts` and 11 tests in `auth-actions.test.ts` pass cleanly with 100% assertions satisfied. |

---

## 2. Test Execution & Build Evidence

### Vitest Test Suite Results
```text
✓ tests/parser.test.ts (9 tests)
✓ tests/device-acc-flow.test.ts (3 tests)
✓ tests/antislop.test.ts (1 test)
✓ tests/rules.test.ts (11 tests)
✓ tests/statistics.test.ts (2 tests)
✓ tests/ingest.test.ts (5 tests)
✓ tests/golden.test.ts (2 tests)
✓ tests/settings.test.ts (5 tests)
✓ tests/employees-f3.test.ts (10 tests)
✓ tests/live-f4.test.ts (3 tests)
✓ tests/live.test.ts (4 tests)
✓ tests/auth-guard.test.ts (8 tests)
✓ tests/adjustments.test.ts (5 tests)
✓ tests/adms.test.ts (10 tests)
✓ tests/employees.test.ts (2 tests)
✓ tests/env.test.ts (3 tests)
✓ tests/auth-actions.test.ts (11 tests)
✓ tests/merge-collision.test.ts (4 tests)
✓ tests/auth.test.ts (2 tests)
✓ tests/export.test.ts (2 tests)

Test Files  20 passed (20)
Tests       102 passed (102)
Duration    3.56s
```

### Production Build Results
```text
▲ Next.js 16.4.6 (webpack)
✓ Running next.config.ts took 50ms
- Cache Components disabled (superseded in P0; previously enabled at F5 time)
- Partial Prefetching enabled
✓ Compiled successfully in 7.3s
  Running TypeScript ...
  Finished TypeScript in 13.2s ...
  Collecting page data using 11 workers ...
✓ Generating static pages using 11 workers (21/21) in 3.6s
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
- **R-25 (Contrast):** Text, status badges, NIK badges, adjustment tags, and action buttons maintain >= 5:1 contrast against both light and dark themes.
- **R-27 (Explicit States):** Attendance ledger and modals feature dedicated loading states, clear empty state ("Belum Ada Catatan Kehadiran") with instructions, and error state with retry.
- **R-32 (Interaction & Accessibility):** Raw punches dialog and adjustment modal implement complete focus management (focus trap within dialog, Escape key dismisses, focus returns to trigger element). Keyboard navigation works across all tabs and presets.
