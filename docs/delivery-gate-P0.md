# Delivery Gate P0: Production Build and Dynamic Auth Guards

**Date:** 2026-11-30
**Milestone:** P0 (The Build Must Pass)
**Status:** PASS

## Verification of External Audit Findings

1. **Confirmed:** `getCurrentSession()` in `src/lib/auth-guard.ts` wrapped `await headers()` inside a broad `catch {}` block, swallowing Next.js internal dynamic-usage and redirect signals (`DYNAMIC_SERVER_USAGE`, `NEXT_REDIRECT`, `NEXT_POSTPONE`).
2. **Confirmed:** Protected pages (`/`, `/attendance`, `/devices`, `/employees/pending`, `/reports`, `/schedules`, `/statistics`) lacked explicit `export const dynamic = "force-dynamic"`, `await connection()`, and `await requirePageSession()`. Similarly, `src/app/setup/page.tsx` called `redirect("/login")` inside a broad `catch {}` block.
3. **Confirmed:** Historical gate docs (`docs/delivery-gate-F2.md` through `docs/delivery-gate-F6.md`) still listed `- Cache Components enabled` even though `cacheComponents` was removed from `next.config.ts` in commit `2112550`.

## Changes Made

1. **`src/lib/auth-guard.ts`**: Imported `unstable_rethrow` from `next/navigation` and called `unstable_rethrow(err)` inside `getCurrentSession()`'s `catch` block so Next.js dynamic bailout, redirect, and postpone signals are never swallowed.
2. **All 11 Protected Pages** (`/`, `/attendance`, `/devices`, `/employees`, `/employees/[id]`, `/employees/pending`, `/payroll`, `/reports`, `/schedules`, `/settings`, `/statistics`): Added `export const dynamic = "force-dynamic"`, `await connection()`, and `await requirePageSession()` so unauthenticated visits redirect cleanly to `/login` and build-time static prerendering never invokes authenticated loaders.
3. **Auth Entry Pages** (`/login`, `/setup`): Added `export const dynamic = "force-dynamic"`, and added `unstable_rethrow(err)` in `src/app/setup/page.tsx` so `redirect("/login")` is never swallowed.
4. **Stale Documentation**: Updated the stale `- Cache Components enabled` line in `docs/delivery-gate-F2.md` through `docs/delivery-gate-F6.md` (marked as superseded: disabled in `next.config.ts`).

## Real Verification Evidence

### 1. Auth Guard and Antislop Unit Tests
Command: `npx vitest run tests/auth-guard.test.ts tests/antislop.test.ts`
Result: Exit code `0` (2 test files passed, 9/9 tests passed).

### 2. Local Production Build (`npm run build`)
Command: `npm run build` (`next build --webpack`)
Result: Exit code `0`
```text
▲ Next.js 16.4.6 (webpack)
- Environments: .env
✓ Running next.config.ts took 51ms
- Experiments (use with caution):
  · serverActions

  Creating an optimized production build ...
✓ Compiled successfully in 4.8s
  Running TypeScript ...
  Finished TypeScript in 4.4s ...
  Collecting page data using 11 workers ...
✓ Generating static pages using 11 workers (9/9) in 1616ms
  Finalizing page optimization ...
  Collecting build traces ...

Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /api/auth/[...all]
├ ƒ /api/employees/[id]/photo
├ ƒ /api/health
├ ƒ /api/live/stream
├ ƒ /api/reports/export
├ ƒ /attendance
├ ƒ /devices
├ ƒ /employees
├ ƒ /employees/[id]
├ ƒ /employees/pending
├ ƒ /iclock/cdata
├ ƒ /iclock/devicecmd
├ ƒ /iclock/getrequest
├ ƒ /login
├ ƒ /payroll
├ ƒ /reports
├ ƒ /schedules
├ ƒ /settings
├ ƒ /setup
└ ƒ /statistics

ƒ Proxy (Middleware)
```

### 3. Docker Production Image Build (`docker build -t absensi-p0-verify .`)
Command: `docker build -t absensi-p0-verify .`
Result: Exit code `0`
```text
#15 [builder 4/5] RUN npx prisma generate -> ✔ Generated Prisma Client (v7.10.1) in 567ms
#16 [builder 5/5] RUN npm run build -> ✓ Compiled successfully in 33.3s, Finished TypeScript in 11.0s, ✓ Generating static pages using 11 workers (9/9) in 735ms (DONE 84.0s)
#21 naming to docker.io/library/absensi-p0-verify:latest -> DONE 6.5s
```

## Notes for Upcoming Milestones
- Observed during `docker build`: build context transferred ~1 GB because `.dockerignore` is not yet present (scheduled for P3).
- `Cache Components` is disabled; all 21 application routes are explicitly `ƒ (Dynamic)` and only `/_not-found` is static.
