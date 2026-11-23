# Delivery Gate Report: Milestone F0 (Authentication Enforcement & Role Matrix)

## Overview
* **Milestone:** F0 (Auth Is Not Enforced - Blocker, Do First)
* **Date:** 2026-11-23
* **Status:** PASS (All 6 core deliverables and verification gates satisfied)
* **Antislop Mode:** during (session override)
* **Em Dash Check:** 0 em dashes in codebase and documentation (verified by automated test)

---

## 1. External Review Findings Verification

Prior to implementation, each finding from the external review was independently audited and verified:

| Finding | Pre-Fix Reality | Status | Action Taken |
|---|---|---|---|
| Missing `/login` page | Zero `/login` route in `src/app/` | Verified | Created accessible `/login` page in Bahasa Indonesia |
| Missing `proxy.ts` / middleware | No Next.js proxy/middleware protecting routes | Verified | Created `src/proxy.ts` protecting all app routes and API endpoints |
| Session check absent in server actions | 0 `requireSession` or `auth.api.getSession` calls | Verified | Added `requireSession()` and `requireRole()` guards to all server actions |
| Better Auth configured but unused | `auth.ts` initialized without session enforcement | Verified | Wired Better Auth with secure secret validation, disabled public sign-up |
| Open endpoints (`/api/live/stream`, `/api/reports/export`) | Anonymous access without session check | Verified | Gated SSE stream with session check (401) and export with role check (ADMIN, HR) |
| Anonymous admin creation via `createUserAccount` | `createUserAccount` callable by anyone | Verified | Gated `createUserAccount` with `requireRole("ADMIN")` |
| `findFirst()` and passwordless `admin@hris.local` auto-create | Present in attendance adjustment and audit trails | Verified | Completely removed hack; all mutations attribute to `session.user.id` |
| Header hardcoded "AD / Admin HR" | Present in `src/components/Header.tsx` | Verified | Replaced with dynamic `useCurrentUser()` initials, name, role, and logout |
| Open public sign-up in Better Auth | `emailAndPassword` lacked `disableSignUp: true` | Verified | Configured `disableSignUp: true` in Better Auth config |

---

## 2. Deliverables & Implementation Details

### Deliverable 1: `/login` Page & User Experience
* **Route:** `src/app/login/page.tsx` and `src/app/login/LoginForm.tsx`.
* **Styling & Standards:** Strictly aligned with `DESIGN.md` palette (`--card-bg`, `--border`, `--text`, `--primary`).
* **UI States:** Loading spinner on submit (`aria-busy`), generic error banner ("Email atau kata sandi tidak valid"), accessible label bindings, keyboard navigable.
* **Layout Isolation:** `AppShell` detects `/login` and renders full-width centered card without sidebar or dashboard header.
* **Redirect Handling:** Captures `callbackUrl` query parameter and redirects user back to their intended route after authentication.
* **Rate Limiting:** Sliding-window rate limiter in `src/lib/rate-limit.ts` (max 5 failed attempts per 15 minutes per IP/email).

### Deliverable 2: Next.js 16 Edge Proxy & Layered Server-Side Guards
* **Edge Proxy (`src/proxy.ts`):** Next.js 16 compliant proxy intercepting all incoming HTTP requests.
  - Whitelist: `/login`, `/setup`, `/api/auth/*`, `/iclock/*`, `/api/health`, static assets (`/_next/*`, `favicon.ico`).
  - Redirects unauthenticated traffic to `/login?callbackUrl=<target>`.
* **Defense in Depth (`src/lib/auth-guard.ts`):** Server-side guards:
  - `getCurrentSession()`: Reads session via Better Auth API from Next.js server headers.
  - `requireSession()`: Enforces authentication; throws `UNAUTHORIZED` if absent.
  - `requireRole(...roles)`: Enforces role authorization; throws `FORBIDDEN` if session role does not match.
  - `requirePageSession()`: Redirects to `/login` if invoked during Server Component rendering.
* **Coverage:** Applied across all server actions in:
  - `src/app/actions/live.ts`
  - `src/app/attendance/actions.ts`
  - `src/app/devices/actions.ts`
  - `src/app/employees/actions.ts`
  - `src/app/employees/pending/actions.ts`
  - `src/app/reports/actions.ts`
  - `src/app/schedules/actions.ts`
  - `src/app/settings/actions.ts`
  - `src/app/statistics/actions.ts`
  - `src/app/api/reports/export/route.ts`
  - `src/app/api/live/stream/route.ts`

### Deliverable 3: Role-Based Access Control (RBAC) Matrix

| Resource / Action | ADMIN | HR | VIEWER |
|---|---|---|---|
| Dashboard Live Board & Telemetry | Allow | Allow | Allow |
| Employee Directory & Detail View | Allow | Allow | Allow (Read Only) |
| Attendance Records & Inspector | Allow | Allow | Allow (Read Only) |
| Manual Attendance Adjustment | Allow | Allow | Hidden in UI, Blocked in Server (403) |
| Device Registry List | Allow | Allow (View Only) | Allow (View Only) |
| Device Approval & Edit & Commands | Allow | Hidden in UI, Blocked in Server (403) | Hidden in UI, Blocked in Server (403) |
| Pending Employee ACC Queue | Allow | Allow | Allow (View Only) |
| Pending Employee Approve / Merge / Ignore | Allow | Allow | Hidden in UI, Blocked in Server (403) |
| Schedule & Shift Management | Allow | Allow | Allow (View Only) |
| Schedule & Shift Mutation | Allow | Allow | Hidden in UI, Blocked in Server (403) |
| Statistics & Leaderboards | Allow | Allow | Allow |
| Reports Preview | Allow | Allow | Allow |
| Reports Export (XLSX / XLS Download) | Allow | Allow | Hidden in UI, Blocked in Server (403) |
| System Settings & User Management | Allow | Hidden in Navigation & Blocked in Server (403) | Hidden in Navigation & Blocked in Server (403) |

### Deliverable 4: First Admin Bootstrap & Setup Flow
* **Bootstrap CLI Script (`scripts/create-admin.ts`):**
  - Executable via `npm run create-admin`.
  - Reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment, falling back to secure interactive prompts.
  - Idempotent: checks for existing account; reports existing admin if already present without corrupting state.
  - Uses `PrismaPg` driver adapter with Argon2id password hashing.
* **One-Time Setup Page (`/setup`):**
  - Route: `src/app/setup/page.tsx` and `src/app/setup/SetupForm.tsx`.
  - Guarded: checks `prisma.user.count()`. If users exist (> 0), immediately redirects to `/login`.
  - Only accessible on an uninitialized instance to create the founding ADMIN account.
* **Clean Session Attribution:**
  - Removed `prisma.user.findFirst()` and auto-creation of passwordless `admin@hris.local`.
  - `Adjustment.adjustedBy`, `AuditLog.userId`, and `Export` logging link directly to `session.user.id`.

### Deliverable 5: Header User Presentation & Secret Validation
* **Header Profile (`src/components/Header.tsx`):**
  - Displays session user initials in an avatar circle.
  - Shows real user name and Indonesian role badge (`Administrator`, `Staf HR`, `Peninjau`).
  - Includes responsive sign-out button calling `authClient.signOut()` and redirecting to `/login`.
* **Fail-Fast Secret Validation (`src/lib/env.ts`):**
  - `BETTER_AUTH_SECRET` must be set with at least 32 characters in all environments.
  - Throws fatal error during boot if secret is missing or under 32 characters.

---

## 3. Verification & Evidence

### Test Execution Results
* **Test Command:** `npx vitest run`
* **Result:** **81 passed across 16 test files (100% pass rate)**.
* **Dedicated Test Suites Added for F0:**
  1. `tests/auth-guard.test.ts` (8 tests):
     - `requireSession` throws UNAUTHORIZED when no session exists.
     - `requireSession` returns valid session when authenticated.
     - `requireRole` allows matching roles and throws FORBIDDEN for unauthorized roles.
  2. `tests/auth-actions.test.ts` (11 tests):
     - Unauthenticated calls to `approveDevice`, `approvePendingEmployee`, `saveShift`, `createAdjustment`, `createUserAccount` throw UNAUTHORIZED.
     - VIEWER role calling mutations (`approveDevice`, `approvePendingEmployee`, `ignorePendingEmployee`, `saveShift`, `createAdjustment`, `createUserAccount`) throws FORBIDDEN.
  3. `tests/export.test.ts`:
     - Unauthenticated export returns 401.
     - VIEWER export returns 403.
     - ADMIN / HR export returns binary attachment with audit logging.
  4. `tests/antislop.test.ts`:
     - 0 em dashes across entire project (PASS).

### Production Build Verification
* **Build Command:** `npm run build`
* **Result:** Exit code 0 across all 21 routes.
* **Routes Compiled:**
  - `ƒ Proxy (Middleware)`: Active.
  - Dynamic route streaming and Partial Prerendering: `login`, `setup`, `settings`, `employees/[id]`, `reports`, `schedules`, `statistics`, `attendance`, `devices`.

---

## 4. Delivery Gate Verdict
* Milestone F0 is **PASS**.
* All external review items resolved with defense-in-depth security, strict role gating, accessible UI, and automated test coverage.
