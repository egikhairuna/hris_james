# Delivery Gate Report: Milestone F1 (Schema, Nomor Induk, Photo & PIN Aliases)

## Overview
* **Milestone:** F1 (Schema: Nomor Induk, Photo, PIN Aliases)
* **Date:** 2026-11-23
* **Status:** PASS (All 3 core deliverables and verification gates satisfied)
* **Antislop Mode:** during (session override)
* **Em Dash Check:** 0 em dashes in codebase and documentation (verified by automated test)

---

## 1. External Review Findings Verification

Prior to implementation, each finding from the external review was independently audited and verified:

| Finding | Pre-Fix Reality | Status | Action Taken |
|---|---|---|---|
| Missing `employeeNo` in Employee model | `Employee` table only held `pin`, lacking Nomor Induk / NIK | Verified | Added `employeeNo String? @unique` to `Employee` model |
| Missing photo metadata | `Employee` lacked `photoPath` and `photoUpdatedAt` | Verified | Added `photoPath String?` and `photoUpdatedAt DateTime?` |
| Destructive Merge rewriting `Punch.pin` | `mergePendingEmployee` ran `prisma.punch.updateMany({ where: { pin: pending.pin }, data: { pin: target.pin } })` | Verified | Replaced with non-destructive `EmployeePinAlias` architecture; raw punches are never rewritten |
| Unique constraint collision risk during Merge | If pending PIN and target PIN had taps on same device at identical timestamp, `updateMany` violated `unique([deviceId, pin, punchTime])` | Verified | Designed `EmployeePinAlias(pin unique, employeeId)` mapping; punches preserved with original hardware PIN |
| Punch resolution decoupled from aliases | `backfillEmployeeAttendance` and reports only queried single `employee.pin` | Verified | Updated queries across ingestion, backfill, schedule, and reports to resolve `[employee.pin, ...pinAliases]` |

---

## 2. Deliverables & Implementation Details

### Deliverable 1: Schema Enhancements & Committed Migration
* **Prisma Schema (`prisma/schema.prisma`):**
  - Added `employeeNo String? @unique` with index.
  - Added `photoPath String?` and `photoUpdatedAt DateTime? @db.Timestamptz(6)`.
  - Added `EmployeePinAlias` model with `pin String @unique`, `employeeId String`, and cascade foreign key to `Employee`.
  - Added `pinAliases EmployeePinAlias[]` relation to `Employee`.
* **Committed Migration (`prisma/migrations/20261123150000_f1_employee_no_photo_pin_alias/migration.sql`):**
  - Applied cleanly via `npx prisma migrate deploy`.
  - Includes backfill SQL:
    ```sql
    UPDATE "employee" SET "employeeNo" = "pin" WHERE "status" = 'ACTIVE' AND "employeeNo" IS NULL;
    ```
  - Prisma client generated and in sync (`node_modules/@prisma/client`).

### Deliverable 2: Non-Destructive Merge Architecture
* **Merge Action (`src/app/employees/pending/actions.ts`):**
  - Removed `prisma.punch.updateMany`.
  - Implemented atomic transaction:
    1. Reassigns existing aliases from `pending` employee to `target` employee.
    2. Upserts `pending.pin` into `EmployeePinAlias` pointing to `target.id`.
    3. Deletes `pending` employee record.
    4. Writes detailed audit log entry (`MERGE_EMPLOYEE`) with `sourcePin`, `targetPin`, and `migratedPins`.
    5. Re-runs `backfillEmployeeAttendance` on target employee across all unified pins.
* **Punch Integrity & Collision Proofing:**
  - Raw hardware punches retain their immutable physical telemetry (`pin`, `deviceId`, `punchTime`).
  - Same-device same-second punches for pending and target pins cannot collide or corrupt database state.

### Deliverable 3: Unified PIN Resolution & Directory Integration
* **Ingestion Pipeline (`src/server/adms/ingest.ts`):**
  - `ingestAttLog`: Checks both `Employee` and `EmployeePinAlias` before auto-enrolling unknown PINs, preventing duplicate pending queues for known aliases.
  - `ingestUserInfo`: Matches device metadata against primary PINs and aliases.
  - `backfillEmployeeAttendance`: Queries punches with `{ pin: { in: allPins } }` where `allPins = [employee.pin, ...pinAliases]`.
* **Attendance Recomputation & Reports:**
  - `ScheduleService.recomputeEmployeeDays`: Includes all PIN aliases when assembling daily punch streams.
  - `assembleReportData`: Groups punches across alias PINs and maps them back to the employee primary PIN.
  - `getLiveBoardData`: Preloads `pinAliases` so live punches from alias PINs display the employee real name.
* **Employee Directory & Actions (`src/app/employees/actions.ts`):**
  - Updated `EmployeeListItem` and `EmployeeDetailResult` to include `employeeNo`, `photoPath`, `photoUpdatedAt`, and `pinAliases`.
  - Enhanced search to filter across `pin`, `name`, and `employeeNo`.
  - Aggregate punch count uses `allPins` across all alias mappings.
* **Approval Dialog (`src/app/employees/pending/PendingList.tsx`):**
  - Added required "Nomor Induk Karyawan (NIK)" input prefilled with PIN and editable.
  - `approvePendingEmployee` enforces unique `employeeNo` validation before transitioning status to `ACTIVE`.

---

## 3. Verification & Evidence

### Test Execution Results
* **Test Command:** `npx vitest run`
* **Result:** **85 passed across 17 test files (100% pass rate)**.
* **Dedicated Test Suite Added for F1:**
  - `tests/merge-collision.test.ts` (4 tests):
    1. Verifies `mergePendingEmployee` does NOT rewrite `Punch.pin` and creates `EmployeePinAlias` instead.
    2. Verifies safe handling of the unique-collision case where pending and target PINs share identical device and timestamp.
    3. Verifies `approvePendingEmployee` requires unique `employeeNo` and defaults to PIN when omitted.
    4. Verifies `approvePendingEmployee` rejects approval if `employeeNo` is already claimed by another employee.
* **Golden Test Acceptance:**
  - `tests/golden.test.ts`: 100% match maintained across all 20 employees and 600 employee-days.

### Production Build Verification
* **Build Command:** `npm run build`
* **Result:** Exit code 0 across all 21 routes.

---

## 4. Delivery Gate Verdict
* Milestone F1 is **PASS**.
* Database schema upgraded, committed migration applied, backfill completed, non-destructive merge with PIN aliases implemented, and automated test coverage passing.
