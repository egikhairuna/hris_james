# Authorization Matrix (Routes and Server Actions)

Every route and server action enforces authentication and role-based access control on the server. `src/proxy.ts` provides an edge redirect convenience only; real authorization is enforced by `requirePageSession()`, `requireSession()`, and `requireRole()`.

## Web Pages

| Route | Allowed Roles | Guard |
| --- | --- | --- |
| `/login` | Public | Dynamic, redirects authenticated users |
| `/setup` | One-time (`SETUP_TOKEN` required in prod; 404 once any user exists) | `notFound()` + `pg_advisory_xact_lock` |
| `/` | ADMIN, HR, VIEWER | `requirePageSession()` |
| `/statistics` | ADMIN, HR, VIEWER | `requirePageSession()` |
| `/employees` | ADMIN, HR, VIEWER (`bankAccount` stripped for VIEWER) | `requirePageSession()` |
| `/employees/[id]` | ADMIN, HR, VIEWER (`bankAccount` stripped for VIEWER) | `requirePageSession()` |
| `/employees/pending` | ADMIN, HR, VIEWER (read-only for VIEWER) | `requirePageSession()` |
| `/attendance` | ADMIN, HR, VIEWER (read-only for VIEWER) | `requirePageSession()` |
| `/reports` | ADMIN, HR, VIEWER (preview only; export blocked for VIEWER) | `requirePageSession()` |
| `/schedules` | ADMIN, HR, VIEWER (read-only for VIEWER) | `requirePageSession()` |
| `/devices` | ADMIN, HR, VIEWER (raw telemetry & ingest errors ADMIN only) | `requirePageSession()` + role check |
| `/payroll` | ADMIN, HR | `requirePageSession()` + role redirect |
| `/settings` | ADMIN | `requirePageSession()` + `requireRole(ADMIN)` |

## API Route Handlers

| Endpoint | Allowed Roles | Notes |
| --- | --- | --- |
| `GET/POST /api/auth/[...all]` | Public (auth flow) | Server-side per-IP + per-email lockout (HTTP 429) on `/sign-in/email` |
| `GET /api/health` | Public (`{status:"ok"}`) / `x-health-token` for details | No device or uptime leak publicly |
| `GET /api/live/stream` | ADMIN, HR, VIEWER | `getCurrentSession()` (401 if unauthenticated) |
| `GET /api/employees/[id]/photo` | ADMIN, HR, VIEWER | `getCurrentSession()` + path traversal protection |
| `GET /api/reports/export` | ADMIN, HR | `getCurrentSession()` + role check (403 for VIEWER) + rate limit |
| `GET/POST /iclock/*` | Physical ADMS Terminal | Hardened in P2 |

## Server Actions

| Module | Action | Allowed Roles |
| --- | --- | --- |
| `src/app/actions/live.ts` | `getLiveBoardData` | ADMIN, HR, VIEWER |
| `src/app/statistics/actions.ts` | `getDailyStatisticsData` | ADMIN, HR, VIEWER |
| `src/app/employees/actions.ts` | `getEmployeesData`, `getEmployeeDetail` | ADMIN, HR, VIEWER (`bankAccount` null for VIEWER) |
| `src/app/employees/actions.ts` | `updateEmployeeProfile`, `removeEmployeePhoto`, `adjustEmployeeDayStatus`, `archiveEmployee`, `restoreEmployeeToActive`, `deleteEmployeePermanently` | ADMIN, HR |
| `src/app/employees/pending/actions.ts` | `getPendingEmployeesData` | ADMIN, HR, VIEWER |
| `src/app/employees/pending/actions.ts` | `approvePendingEmployee`, `mergePendingEmployee`, `ignorePendingEmployee`, `restorePendingEmployee`, `deleteIgnoredEmployee`, `bulkApprovePendingEmployees`, `syncUsersFromDevice` | ADMIN, HR |
| `src/app/attendance/actions.ts` | `getAttendanceRecordsData`, `getRawPunchesForDay` | ADMIN, HR, VIEWER |
| `src/app/attendance/actions.ts` | `submitManualAdjustment` | ADMIN, HR |
| `src/app/reports/actions.ts` | `getReportsData` | ADMIN, HR, VIEWER |
| `src/app/payroll/actions.ts` | `getPayrollData`, `savePayrollRecord` | ADMIN, HR (`sendPayslipEmail` removed) |
| `src/app/devices/actions.ts` | `getDevicesData` | ADMIN, HR, VIEWER |
| `src/app/devices/actions.ts` | `getPendingDeviceBannerStatus` | ADMIN, HR |
| `src/app/devices/actions.ts` | `getRawRequests`, `getIngestErrors`, `approveDevice`, `updateDevice`, `requestUserListFromDevice` | ADMIN |
| `src/app/settings/actions.ts` | `getSettingsData`, `updateSystemSettings`, `createUser` | ADMIN |
| `src/app/settings/actions.ts` | `createDepartment`, `updateDepartment`, `deleteDepartment`, `createHoliday`, `deleteHoliday` | ADMIN, HR |
| `src/app/schedules/actions.ts` | `getSchedulesData` | ADMIN, HR, VIEWER |
| `src/app/schedules/actions.ts` | `createShift`, `updateShift`, `deleteShift`, `assignSchedule` | ADMIN, HR |
