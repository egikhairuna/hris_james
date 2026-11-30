# Delivery Gate P1: Security, Access Control, and Secrets

**Date:** 2026-11-30
**Milestone:** P1 (Security: Access Control and Secrets)
**Status:** PASS (with user-approved Payroll UI preservation)

## Scope and User-Approved Decisions

1. **Payroll UI & WhatsApp Save Flow Preserved:** Per explicit user instruction, `src/app/payroll/PayrollView.tsx` and the "Salin Teks -> auto-save to DB" workflow were kept intact. Access control was tightened behind the scenes:
   - `getPayrollData()` upgraded from `requireSession()` to `requireRole(UserRole.ADMIN, UserRole.HR)`.
   - `/payroll` page redirects non-ADMIN/HR users to `/` and Sidebar hides `/payroll` from `VIEWER`.
   - Unused `sendPayslipEmail()` and `nodemailer` import were removed from `src/app/payroll/actions.ts` (eliminating arbitrary recipient/HTML email abuse).
   - Real-looking bank account example (`BCA 1370366906`) removed from `prisma/schema.prisma` comment.
   - Plaintext `bankAccount` storage for ADMIN/HR is documented as an accepted risk per user preference; `bankAccount` is stripped (`null`) for `VIEWER` in `getEmployeesData()` and `getEmployeeDetail()`.
2. **Least Privilege for Device & Audit Reads:**
   - `getRawRequests()` and `getIngestErrors()` in `src/app/devices/actions.ts` restricted to `ADMIN` only; `src/app/devices/page.tsx` only loads/renders raw telemetry and ingest errors for `ADMIN`.
   - `getPendingDeviceBannerStatus()` guarded with `requireRole(UserRole.ADMIN, UserRole.HR)` (fails closed for unauthenticated/VIEWER).
   - `docs/authz-matrix.md` authored covering every page, API route, and server action.
3. **Zero Default Credentials (`scripts/create-admin.ts`):**
   - Removed `admin@hris.local` and `admin_password_123` fallbacks; CLI now fails with exit code 1 unless valid `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 12 chars, non-common) are supplied or entered interactively.
   - Revokes all existing sessions on admin password/role update.
4. **Hardened `/setup`:**
   - Returns HTTP 404 (`notFound()`) once any user exists or in production when `SETUP_TOKEN` is unset.
   - Validates `SETUP_TOKEN` via `crypto.timingSafeEqual` and wraps first-admin creation in a Prisma transaction with `pg_advisory_xact_lock(74829101)` to prevent concurrent race conditions.
5. **Server-Side Auth Throttling, Password Policy, and Session Hardening:**
   - `src/lib/password-policy.ts`: enforces minimum 12 characters and rejects top common passwords across `/setup`, `create-admin.ts`, and `settings/actions.ts`.
   - `src/lib/auth.ts`: OWASP argon2id parameters documented (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), `cookieCache` disabled so role changes take effect immediately, 12h session expiry, `httpOnly`/`sameSite: lax`/`secure` in production, Better Auth `rateLimit` enabled.
   - `src/app/api/auth/[...all]/route.ts`: enforces server-side per-IP (15 req/min) and per-email (5 failed attempts / 15 min lockout returning HTTP 429 + `Retry-After`) directly on `/api/auth/sign-in/email`.
6. **Proxy, Instrumentation, Security Headers, and `/api/health`:**
   - `src/proxy.ts`: tightened static bypass to `/_next/` and explicit public asset files only (no wildcard `.png`/`.js` bypass).
   - `src/instrumentation.ts`: never swallows uncaught exceptions in production; dev-only benign `ECONNRESET`/`AbortError` filter rethrows all other errors.
   - `next.config.ts`: added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY`, `Content-Security-Policy` (no `unsafe-eval`, `frame-ancestors 'none'`), and production `Strict-Transport-Security`.
   - `src/app/api/health/route.ts`: returns only `{ "status": "ok" }` publicly; detailed diagnostics require `x-health-token` matching `HEALTH_CHECK_TOKEN`.

## Real Verification Evidence

### 1. TypeScript and Security Test Suite
Command: `npx tsc --noEmit ; npx vitest run tests/p1-security.test.ts tests/auth-guard.test.ts tests/auth-actions.test.ts tests/antislop.test.ts`
Result: Exit code `0` (`4 passed (4)`, `25 passed (25)`).

### 2. Live Security Headers Verification (`HEAD http://localhost:3098/login`)
```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
Permissions-Policy: camera=(), microphone=(), geolocation=()
Referrer-Policy: strict-origin-when-cross-origin
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
```
*(In production `NODE_ENV=production`, `Strict-Transport-Security: max-age=31536000; includeSubDomains` is also added.)*
