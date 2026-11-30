# Delivery Gate P2: ADMS Endpoint Hardening and SSE Broker

**Date:** 2026-11-30
**Milestone:** P2 (ADMS Endpoint Hardening)
**Status:** PASS

## Changes Made

1. **Shared ADMS HTTP Security Guards (`src/server/adms/http-guard.ts`):**
   - **Rate Limiting:** Per-IP (120 req/min) and per-SN (60 req/min) sliding-window limits returning HTTP `429` with `Retry-After` on all `/iclock/*` routes (`/iclock/cdata`, `/iclock/getrequest`, `/iclock/devicecmd`).
   - **Streaming Body Cap (HTTP 413):** `readBoundedBody()` checks `Content-Length` first and streams `req.body.getReader()` chunk-by-chunk, aborting and returning HTTP `413 Payload Too Large` if payload exceeds 1 MB before buffering.
   - **SN Validation:** `validateDeviceSn()` enforces 4..64 chars `[A-Za-z0-9_-]`, returning HTTP `400` for malformed SNs.
   - **Header Sanitization:** `stripSensitiveHeaders()` strips `cookie`, `set-cookie`, `authorization`, `proxy-authorization`, and `x-api-key` before raw telemetry persistence.
   - **Trusted Proxy IP Extraction:** `extractTrustedClientIp()` ignores `x-forwarded-for` unless `TRUSTED_PROXY=true`, and when enabled takes the last hop appended by our reverse proxy.
2. **Capture Caps & Scheduled Pruning (`src/server/adms/capture.ts`):**
   - Caps auto-registered `PENDING` devices at 20 (`MAX_PENDING_DEVICES`); unknown SNs beyond the cap are dropped without creating DB rows.
   - Caps raw telemetry storage at 120 rows/device/hour (`MAX_RAW_PER_DEVICE_PER_HOUR`).
   - Skips storing empty `/iclock/getrequest` polls (still updates `device.lastSeenAt` and `lastIp`).
   - Schedules daily retention pruning (`maybeRunScheduledPrune()`) guarded by Postgres advisory lock (`pg_try_advisory_lock(74829202)`) with configurable `ADMS_RAW_RETENTION_DAYS` (default 14 days).
3. **Device Commands & Real Capture Notes (`src/server/adms/command.ts`):**
   - Removed unverified "Official ZKTeco PUSH protocol command" claim; switched `AdmsCommandService.enqueueCommand` to generate positive numeric command IDs compatible with `C:<ID>:<CMD>`.
   - **Real Hardware Capture Status:** Physical terminal `GED7250300628` (`Ver 8.0.4.3-20230515`, `pushver=2.4.1`) was observed live during dev sessions for `GET /iclock/cdata?SN=...&options=all&language=69&pushver=2.4.1`, `GET /iclock/getrequest?SN=...&INFO=...`, `POST /iclock/cdata?table=ATTLOG`, and `POST /iclock/cdata?table=OPERLOG` (user sync covered by `tests/adms.test.ts` real OPERLOG test).
4. **Global Singleton SSE Broker (`src/server/live/events.ts`):**
   - Moved `EventEmitter`, 100-event replay buffer, and sequence counter onto `globalThis.__absensiLiveBroker` so all route handlers and server actions share one broker instance in single-container VPS deployments.
   - Fixed misleading comment regarding Postgres `LISTEN/NOTIFY`.

## Real Verification Evidence

- Command: `npx tsc --noEmit ; npx vitest run tests/p2-adms-hardening.test.ts tests/adms.test.ts tests/antislop.test.ts`
- Result: Exit code `0` (`3 test files passed`, `19/19 tests passed`), including live delivery of `TAP` event from `publishLiveEvent` into an open `/api/live/stream` SSE `ReadableStream`.
