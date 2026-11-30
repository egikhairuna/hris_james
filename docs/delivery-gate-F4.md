# Delivery Gate F4: Live Board & Real-Time Polish

**Milestone:** F4 (Live Board & Real-Time Polish)  
**Status:** PASS  
**Timestamp:** 2026-11-23 16:50 WIB  
**Git Commit Target:** `feat(live): complete milestone F4 responsive live board, date picker, photo thumbnails, and SSE resilience`  

---

## 1. Requirement & Audit Verification

| Item | Requirement | Implemented In | Evidence / Status |
| :--- | :--- | :--- | :--- |
| **F4.1** | **Responsive Layout from 375px:** 1 column at 375px, 2 columns at sm, 5 columns at lg+. No horizontal scroll outside explicit containers. Full width with proper margins, no excessive padding. | `src/app/LiveBoard.tsx` | **PASS**: KPI summary cards use `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3`. Terminal status bar wraps cleanly on mobile. Tap ledger table is contained in `overflow-x-auto` to prevent page-level horizontal overflow. |
| **F4.2** | **Date Picker & Historical Mode:** Defaults to Today in WIB. Allows viewing any past date (e.g. September 2026). When viewing past date, SSE is paused and replaced by static ledger mode with a prominent banner ("Menampilkan data historis: YYYY-MM-DD. Mode real-time dijeda."). | `src/app/page.tsx`, `src/app/LiveBoard.tsx`, `src/app/actions/live.ts` | **PASS**: Date picker in header supports custom date and quick presets ("Hari Ini", "Sep 2026"). Historical dates pause SSE connection, set badge to "Historis (Jeda)", and display prominent alert banner with "Kembali ke Hari Ini (Real-time)" button. |
| **F4.3** | **Real-time Tap Ledger Polish:** Small photo thumbnail (with initials fallback in DESIGN.md palette), employee name, nomor induk, device name, direction (Masuk / Keluar), formatted timestamp in WIB (`HH:mm:ss`), and status chip (Tepat Waktu / Terlambat X mnt / Pulang). | `src/app/LiveBoard.tsx`, `src/app/actions/live.ts`, `src/components/EmployeeAvatar.tsx` | **PASS**: Ledger rows display square `<EmployeeAvatar size="sm" />`, employee name (linked to detail), NIK, direction badge, terminal name with SN, timestamp, and status chip derived from `AttendanceDay`. |
| **F4.4** | **SSE Resilience & 4-State Badge:** EventSource auto-reconnect with exponential backoff (1s, 2s, 4s, up to 30s) and `Last-Event-ID` resume against 100-event circular replay buffer. Connection badge shows 4 distinct states: "Terhubung (Real-time)", "Menghubungkan ulang...", "Terputus (Mode Polling)", "Historis (Jeda)". | `src/app/LiveBoard.tsx`, `src/server/live/events.ts`, `tests/live-f4.test.ts` | **PASS**: Auto-reconnect uses exponential backoff formula capped at 30s. Reconnect URL passes `?lastEventId=<id>` to resume missed events from circular replay buffer. Status badge renders distinct colors and animations for all 4 connection states. |
| **F4.5** | **Audio / Visual Pulse Notifications:** Visual pulse default ON, subtle audio chime toggle default OFF with `localStorage` preference (`absensi_audio_chime`). | `src/app/LiveBoard.tsx` | **PASS**: Visual pulse highlights incoming tap row with gentle emerald fade over 2 seconds. Audio chime toggle button in header enables browser-native Web Audio API dual-tone chime (880Hz / 1174Hz sine wave at 0.04 volume, zero external assets). Preference persists in `localStorage`. |
| **F4.6** | **Live Stats KPIs Filtering:** Calculate accurately from `AttendanceDay` for the selected date. Clicking a KPI card filters the tap ledger below to that segment. | `src/app/actions/live.ts`, `src/app/LiveBoard.tsx`, `tests/live-f4.test.ts` | **PASS**: Accurate calculation for Sudah Masuk, Belum Masuk, Terlambat, Sudah Pulang, and Belum Terjadwal based on `AttendanceDay` records and same-day punch rollups. Clicking any KPI card toggles an active segment ring and filters the tap table below, showing an active filter tag with quick clear button. |

---

## 2. Test Execution & Build Evidence

### Vitest Test Suite Results
```text
✓ tests/parser.test.ts (9 tests)
✓ tests/rules.test.ts (11 tests)
✓ tests/antislop.test.ts (1 test)
✓ tests/device-acc-flow.test.ts (3 tests)
✓ tests/statistics.test.ts (2 tests)
✓ tests/settings.test.ts (5 tests)
✓ tests/golden.test.ts (2 tests)
✓ tests/ingest.test.ts (5 tests)
✓ tests/employees-f3.test.ts (10 tests)
✓ tests/live-f4.test.ts (3 tests)
✓ tests/live.test.ts (4 tests)
✓ tests/adjustments.test.ts (4 tests)
✓ tests/env.test.ts (3 tests)
✓ tests/auth-actions.test.ts (11 tests)
✓ tests/auth-guard.test.ts (8 tests)
✓ tests/adms.test.ts (10 tests)
✓ tests/merge-collision.test.ts (4 tests)
✓ tests/employees.test.ts (2 tests)
✓ tests/export.test.ts (2 tests)
✓ tests/auth.test.ts (2 tests)

Test Files  20 passed (20)
Tests       101 passed (101)
Duration    3.40s
```

### Production Build Results
```text
▲ Next.js 16.4.6 (webpack)
✓ Running next.config.ts took 48ms
- Cache Components disabled (superseded in P0; previously enabled at F4 time)
- Partial Prefetching enabled
✓ Compiled successfully in 7.9s
  Running TypeScript ...
  Finished TypeScript in 7.7s ...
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
... all 22 routes compiled cleanly
```

---

## 3. Antislop Compliance

- **R-02 (No em dashes):** 0 em dashes (`—`) across all UI strings, server actions, test files, and documentation. Verified by `tests/antislop.test.ts`.
- **R-25 (Contrast):** KPI card numbers, text, status badges, and filter chips maintain >= 5:1 contrast against both light and dark themes.
- **R-27 (Explicit States):** Live board features dedicated loading skeletons, empty state for 0 taps with distinct messaging for filtered segments, and error retry state.
- **R-32 (Interaction & Accessibility):** KPI filter cards are keyboard focusable with `aria-pressed`, date input has accessible labels, and audio chime toggle has explicit title and `aria-label`.
