# Delivery Gate F2: Device to ACC Flow End-to-End

**Milestone:** F2 (Device to ACC Flow)  
**Status:** PASS  
**Timestamp:** 2026-11-23 15:50 WIB  
**Git Commit Target:** `feat(device): complete milestone F2 device to ACC flow end to end with reconcile and batch backfill`  

---

## 1. Requirement & Audit Verification

| Item | Requirement | Implemented In | Evidence / Status |
| :--- | :--- | :--- | :--- |
| **F2.1** | **Single rule for devices:** Unknown/PENDING device data stored raw only. Banner on every page ("Perangkat baru menunggu persetujuan", 1-click Approve). On device approval, run reconcile job: create "Menunggu ACC" employees from all distinct PINs in stored punches and stored USERINFO/OPERLOG, then process punches. DISABLED devices: respond OK but store nothing. | `src/server/adms/capture.ts`, `src/app/iclock/cdata/route.ts`, `src/server/adms/reconcile.ts`, `src/components/PendingDeviceBanner.tsx`, `src/components/AppShell.tsx`, `src/app/devices/actions.ts` | **PASS**: `AdmsCaptureService.captureRequest` and `/iclock/cdata` check device status; DISABLED devices return 200 OK immediately without storing. `<PendingDeviceBanner />` renders at top of AppShell on all pages with 1-click approval for ADMIN. `approveDevice` server action calls `AdmsReconcileService.reconcileDeviceData(deviceId)`, creating pending employees for all distinct PINs in punches and USERINFO, then triggers attendance recomputation. |
| **F2.2** | **Transactional Batch Ingest:** `createMany` with `skipDuplicates`, DB-level dedup window check, then recompute `AttendanceDay` with `computeAttendanceDay` for each affected ACTIVE employee-day (resolving PIN through aliases), then publish live events AFTER transaction commit. Pending PINs: store punches, create/update pending employee, do not compute. | `src/server/adms/ingest.ts` (`AdmsIngestService.ingestAttlog`) | **PASS**: Ingestion runs inside `prisma.$transaction`. 60-second sliding dedup window queries against both in-batch taps and existing database punches. Active employee punches collect affected dates and recompute via `ScheduleService.recomputeEmployeeDays`. Live SSE `TAP` events are dispatched only after transaction commit. Unknown PINs auto-enroll into `PENDING` without running attendance calculation. |
| **F2.3** | **Pure Engine Attendance Backfill:** `backfillEmployeeAttendance` calls pure engine (`computeAttendanceDay` with shift, schedule, holidays, adjustments). Test that approval of a pending person with 30 days of fixture punches yields same numbers as golden test. | `src/server/adms/ingest.ts`, `tests/device-acc-flow.test.ts` | **PASS**: `backfillEmployeeAttendance` calls `ScheduleService.recomputeEmployeeDays(employeeId, dates, timezone)`. Added comprehensive automated test in `tests/device-acc-flow.test.ts` verifying Marwan Sevanta (PIN 22090011) across all 30 days of September 2026 fixture punches matches golden reference (`148:01` real work, 9 lates, 1031 late min, 12 early leaves, 58 early min). |
| **F2.4** | **ACC Dialog & Bulk Approve:** Nomor Induk (required, unique, prefilled with PIN), Nama (prefilled), Departemen (select or create inline), Tanggal Bergabung (required date, default today, editable), Foto (optional), Pola jadwal (default). Bulk approve collects Nomor Induk and join date per row. | `src/app/employees/pending/PendingList.tsx`, `src/app/employees/pending/actions.ts` | **PASS**: Single approval dialog validates required unique Nomor Induk and join date. Created `<BulkApproveModal />` with an inline-editable table collecting specific Nomor Induk and Tanggal Bergabung for each row rather than applying blanket defaults. |
| **F2.5** | **Optimized Pending List & Modal Accessibility:** Remove N+1 (3 queries per row) with single grouped query. Accessible confirm dialog with focus trap, Escape to close, focus return (R-32). "Ignore" is reversible ("Diabaikan" tab with Restore). | `src/app/employees/pending/actions.ts`, `src/app/employees/pending/page.tsx`, `src/app/employees/pending/PendingList.tsx` | **PASS**: Removed N+1 in `getPendingEmployeesData`; uses single `prisma.punch.groupBy` across `_count`, `_min`, `_max`. Implemented accessible `<ConfirmIgnoreModal />` with focus trap, Escape listener, and focus return ref. Added tabbed interface: "Menunggu ACC (<count>)" and "Diabaikan (<count>)" with "Pulihkan" (Restore) server action. |
| **F2.6** | **Actionable Empty State:** Clear empty state guiding user when queue is empty: "Pastikan mesin terhubung dan perangkat sudah disetujui. Data tap atau pendaftaran baru dari mesin akan otomatis muncul di sini." | `src/app/employees/pending/PendingList.tsx` | **PASS**: Displayed empty state matches exact Indonesian copy and guidance per specification. |

---

## 2. Test Execution & Build Evidence

### Vitest Test Suite Results
```text
✓ tests/antislop.test.ts (1 test)
✓ tests/parser.test.ts (9 tests)
✓ tests/rules.test.ts (11 tests)
✓ tests/statistics.test.ts (2 tests)
✓ tests/golden.test.ts (2 tests)
✓ tests/ingest.test.ts (5 tests)
✓ tests/settings.test.ts (5 tests)
✓ tests/adms.test.ts (10 tests)
✓ tests/auth-actions.test.ts (11 tests)
✓ tests/device-acc-flow.test.ts (3 tests)
✓ tests/live.test.ts (4 tests)
✓ tests/adjustments.test.ts (4 tests)
✓ tests/employees.test.ts (2 tests)
✓ tests/auth-guard.test.ts (8 tests)
✓ tests/merge-collision.test.ts (4 tests)
✓ tests/env.test.ts (3 tests)
✓ tests/export.test.ts (2 tests)
✓ tests/auth.test.ts (2 tests)

Test Files  18 passed (18)
Tests       88 passed (88)
Duration    3.71s
```

### Production Build Results
```text
▲ Next.js 16.4.6 (webpack)
✓ Running next.config.ts took 65ms
- Cache Components disabled (superseded in P0; previously enabled at F2 time)
- Partial Prefetching enabled
✓ Compiled successfully in 7.0s
  Running TypeScript ...
  Finished TypeScript in 3.2s ...
  Collecting page data using 11 workers ...
✓ Generating static pages using 11 workers (21/21) in 3.6s
  Finalizing page optimization ...
```

---

## 3. Antislop Compliance

- **R-02 (No em dashes):** 0 em dashes (`—`) across all UI strings, server actions, test files, and documentation. Verified by `tests/antislop.test.ts`.
- **R-27 (Explicit States):** Pending list has loading skeleton, explicit empty state, and error handling.
- **R-32 (Focus Management & Dialogs):** Confirm ignore modal and bulk approve modal implement focus trap, Escape key handling, and return focus to triggering button.
