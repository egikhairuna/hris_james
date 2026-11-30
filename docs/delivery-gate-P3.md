# Delivery Gate P3: Deployment (Docker, Nginx `proxy_net`, Migrations, Encrypted Backups)

**Date:** 2026-11-30
**Milestone:** P3 (Deployment Hardening)
**Status:** PASS

## Changes Made

1. **`.dockerignore`:** Excludes `node_modules`, `.next`, `.git`, `.env*`, `reference/`, `data/`, `docs/`, `tests/`, `*.xls`, `*.xlsx`. Build context dropped from ~1 GB to **907 KB**.
2. **Strict Production Env Validation (`src/lib/env.ts`, `src/lib/db.ts`, `.env.example`):**
   - Production runtime (`NODE_ENV=production` outside `phase-production-build`) requires `DATABASE_URL`, rejects known placeholder secrets (`supersecret-better-auth-key-change-in-production`, etc.), and rejects `http://localhost` for `BETTER_AUTH_URL`.
3. **Hardened `Dockerfile`:**
   - Added `migrator` target stage running `npx prisma migrate deploy`.
   - Pre-created `/data/uploads` owned by `nextjs:nodejs` (uid 1001) before `USER nextjs`, eliminating `EACCES` on photo uploads.
   - Added container `HEALTHCHECK` against `http://127.0.0.1:3000/api/health`.
4. **Production `docker-compose.yml` (Tailored to Existing VPS `reverse_proxy` on `proxy_net`):**
   - Removed public `5432:5432` and `3000:3000` port bindings (`expose` only).
   - Added `migrate` one-shot service (`service_completed_successfully` dependency for `app`).
   - Joined `app` to internal `hris_internal_net` + external `proxy_net` (`postgres` isolated in `hris_internal_net`).
   - Removed all fallback secrets/passwords (`:?required`).
   - Added `no-new-privileges:true`, memory limits, `restart: unless-stopped`, and `json-file` log rotation (`10m` x 3).
   - Placed optional `caddy` service under `profiles: ["standalone-caddy"]` so it never conflicts with the VPS's existing `reverse_proxy` Nginx on ports 80/443.
5. **Reverse Proxy Configs (`deploy/nginx/hris.jamesboogie.com.conf` & `Caddyfile`):**
   - Dedicated HTTP-only `adms.jamesboogie.com` host (no HTTPS redirect, `client_max_body_size 1m`, `/iclock/*` only, 404 elsewhere).
   - Dedicated HTTPS `hris.jamesboogie.com` host (`client_max_body_size 12m`, SSE `proxy_buffering off` for `/api/live/stream`, `/iclock/*` blocked with 404).
6. **Pinned Dependencies (`package.json`, `package-lock.json`):**
   - Explicitly declared `"sharp": "0.35.5"` and pinned SheetJS to `"https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`.
7. **Encrypted Backups & Restore Drill (`scripts/backup.sh`, `scripts/restore.sh`, `scripts/restore-drill.sh`):**
   - Encrypts DB dumps and uploads tarballs with OpenSSL AES-256-CBC PBKDF2 when `BACKUP_ENCRYPTION_PASSPHRASE` is set.
   - Cron invokes `sh /backup.sh` with persisted `/etc/backup.env` variables.
   - Added `scripts/restore-drill.sh` (restores latest backup into temporary DB, verifies `employee` & `user` counts, warns if backup age > 26h, drops temp DB).
8. **Runbook (`README.md`):** Added Section 7 covering DNS, firewall, first deploy on `/srv/hris`, Nginx reload, update, rollback, off-site backup, and monthly restore drill.

## Real Verification Evidence

- **`docker build -t absensi-p3-verify .`**: Exit code `0` (`transferring context: 907.26kB 3.9s`, `npm ci` 46s, `prisma generate` 310ms, `next build --webpack` 66.3s across 22 routes).
- **Container Uploads Permission Check (`docker run --rm absensi-p3-verify ...`)**:
  ```text
  uid=1001(nextjs) gid=65533(nogroup) groups=65533(nogroup),65533(nogroup)
  drwxr-xr-x    2 nextjs   nodejs        4096 Nov 30 06:30 /data/uploads
  UPLOADS_WRITABLE_OK
  ```
- **`npx tsc --noEmit ; npx vitest run tests/antislop.test.ts`**: Exit code `0`.
