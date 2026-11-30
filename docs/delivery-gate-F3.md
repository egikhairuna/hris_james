# Delivery Gate F3: Employees Directory (Grid Cards & List), Photo Upload & Profile Management

**Milestone:** F3 (Employees: Grid cards + List, Photos)  
**Status:** PASS  
**Timestamp:** 2026-11-23 16:05 WIB  
**Git Commit Target:** `feat(employees): complete milestone F3 employee grid cards, dense list, photo upload, and URL-driven filters`  

---

## 1. Requirement & Audit Verification

| Item | Requirement | Implemented In | Evidence / Status |
| :--- | :--- | :--- | :--- |
| **F3.1** | **View toggle Grid \| List on /employees:** Default Grid. Persist in URL (`?view=grid\|list&q=&dept=&status=&page=`) and remember last choice in `localStorage` (wrapped in try/catch). Server-driven, URL-driven filters (name, nomor induk, PIN; department; status). | `src/app/employees/page.tsx`, `src/app/employees/EmployeeList.tsx`, `src/app/employees/actions.ts` | **PASS**: Toggle switches between Grid and List views. Remembers selection in `localStorage` with `try/catch` and synchronizes with URL parameters via `router.replace`. Filters for search query (`q`), department (`dept`), and status (`status`) are URL-driven and server-evaluated. |
| **F3.2** | **Card (grid) View:** Square photo area (initials avatar fallback in DESIGN.md palette, no stock/AI faces per R-22/R-23), name, nomor induk, department, status badge, joined date with tenure, and TODAY's real attendance chip (Masuk HH:mm / Terlambat / Libur / Belum masuk) from `AttendanceDay`. Card links to detail page. Columns: 1 at 375px (compact horizontal card), 2 at sm, 3 at lg, 4 to 5 at 2xl. R-14 exception documented in `docs/design-decisions.md`. Clear visual hierarchy. | `src/app/employees/EmployeeList.tsx`, `src/components/EmployeeAvatar.tsx`, `src/app/employees/actions.ts`, `docs/design-decisions.md` | **PASS**: Responsive card grid implemented with compact horizontal layout at 375px mobile breakpoint and 2/3/4-col on larger screens. Displays square photo/initials avatar, name, quiet NIK, department, status badge, formatted tenure (`X thn Y bln`), and real-time attendance chip from `AttendanceDay`. Entire card is an accessible link to `/employees/[id]`. Reason recorded in `docs/design-decisions.md`. |
| **F3.3** | **List View:** Dense table with small round thumbnail, nomor induk, name, department, status, joined date with tenure, today's chip, actions (Detail & Edit). Horizontal scroll only inside its own container. | `src/app/employees/EmployeeList.tsx` | **PASS**: Dense table view with `overflow-x-auto` container. Features circular avatar thumbnail, NIK, employee name, department, status badge, join date with tenure, real-time attendance chip, and action buttons. |
| **F3.4** | **All States:** Loading skeleton for both views (Grid and List), explicit empty states (no employees vs no search results with reset filter button), and error state with retry button. | `src/app/employees/EmployeeList.tsx` | **PASS**: Skeletons with `aria-busy="true"` render during partial prerendering and search transitions. Clear empty state for zero registered employees and filter-specific empty state with "Reset Filter Pencarian". Error state provides "Coba Lagi" action. |
| **F3.5** | **Employee Edit Dialog (ADMIN/HR):** Name, nomor induk, department, joined date, status (deactivate sets leftAt), photo upload & removal. | `src/components/EmployeeEditModal.tsx`, `src/app/employees/actions.ts` | **PASS**: `<EmployeeEditModal />` accessible dialog (focus trap, Escape key handling, focus return) allows ADMIN and HR to edit profile fields, enforce unique Nomor Induk (NIK), adjust join date, deactivate status (automatically recording `leftAt`), and upload or delete photos. |
| **F3.6** | **Photo Handling (UU PDP Compliant):** Upload from file or phone camera (`capture`), accepts jpeg/png/webp up to 5 MB, binary magic bytes validation, square crop UI/engine, server-side resize with `sharp` to 512x512 full and 128x128 thumb, WebP re-encoding, EXIF stripping. Stored in volume (`/data/uploads`), not `public/`. Served through authenticated route `/api/employees/[id]/photo?size=thumb\|full` with ETag and private Cache-Control. Volume backed up in `scripts/backup.sh` and `restore.sh`. Audit-logged (`PHOTO_UPDATE`, `PHOTO_DELETE`). | `src/lib/photo-storage.ts`, `src/app/api/employees/[id]/photo/route.ts`, `docker-compose.yml`, `scripts/backup.sh`, `scripts/restore.sh`, `src/app/employees/actions.ts` | **PASS**: Magic bytes verified for JPEG, PNG, and WebP buffers. `sharp` strips EXIF metadata, crops to square, and generates 512x512 and 128x128 WebP assets saved to `/data/uploads`. Served via authenticated route with session check, `ETag`, and `Cache-Control: private, max-age=3600`. Backed up via tarball in `backup.sh` and `restore.sh`. Audit logs record photo lifecycle. |
| **F3.7** | **Employee Detail:** Show photo and nomor induk, default month = current month in WIB (removed hardcoded 2026/9), preserve month in URL (`?m=YYYY-MM`). | `src/app/employees/[id]/page.tsx`, `src/app/employees/[id]/EmployeeDetailView.tsx`, `src/app/employees/actions.ts`, `src/lib/employee-utils.ts` | **PASS**: Detail view shows square photo avatar, prominent NIK, and tenure. Month defaults to current WIB month (`Asia/Jakarta`) using `getCurrentWibMonth()`. Month picker and navigation buttons synchronize with URL query parameter `?m=YYYY-MM`. |

---

## 2. Test Execution & Build Evidence

### Vitest Test Suite Results
```text
✓ tests/antislop.test.ts (1 test)
✓ tests/parser.test.ts (9 tests)
✓ tests/rules.test.ts (11 tests)
✓ tests/device-acc-flow.test.ts (3 tests)
✓ tests/statistics.test.ts (2 tests)
✓ tests/golden.test.ts (2 tests)
✓ tests/ingest.test.ts (5 tests)
✓ tests/settings.test.ts (5 tests)
✓ tests/employees-f3.test.ts (10 tests)
✓ tests/live.test.ts (4 tests)
✓ tests/adjustments.test.ts (4 tests)
✓ tests/employees.test.ts (2 tests)
✓ tests/auth-guard.test.ts (8 tests)
✓ tests/adms.test.ts (10 tests)
✓ tests/auth-actions.test.ts (11 tests)
✓ tests/env.test.ts (3 tests)
✓ tests/merge-collision.test.ts (4 tests)
✓ tests/export.test.ts (2 tests)
✓ tests/auth.test.ts (2 tests)

Test Files  19 passed (19)
Tests       98 passed (98)
Duration    3.83s
```

### Production Build Results
```text
▲ Next.js 16.4.6 (webpack)
✓ Running next.config.ts took 48ms
- Cache Components disabled (superseded in P0; previously enabled at F3 time)
- Partial Prefetching enabled
✓ Compiled successfully in 11.0s
  Running TypeScript ...
  Finished TypeScript in 13.1s ...
  Collecting page data using 11 workers ...
✓ Generating static pages using 11 workers (21/21) in 3.7s
  Finalizing page optimization ...

Route (app)
├ ƒ /api/employees/[id]/photo
├ ◐ /employees
├ ◐ /employees/[id]
... all 22 routes compiled cleanly
```

---

## 3. Antislop Compliance

- **R-02 (No em dashes):** 0 em dashes (`—`) across all UI strings, server actions, test files, and documentation. Verified by `tests/antislop.test.ts`.
- **R-14 Exception Documented:** Card grid layout exception recorded in `docs/design-decisions.md` per R-31.
- **R-22 / R-23 (No stock / AI faces):** Profile avatars strictly use actual employee uploads or deterministic initials avatars styled with the `DESIGN.md` palette.
- **R-25 (Contrast):** Text hierarchy on cards, badges, and chips maintains >= 5:1 contrast against light and dark surfaces.
- **R-27 (Explicit States):** Grid and List views feature dedicated loading skeletons, empty states (global vs search), and error retry states.
- **R-32 (Focus Management & Dialogs):** `<EmployeeEditModal />` implements focus trap, Escape key handling, and returns focus to triggering element.
