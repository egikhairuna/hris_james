# Production Go-Live Verification Checklist (P5)

**Date:** 2026-11-30
**Target Production Hosts:**
- Web HRIS (HTTPS): `https://hris.jamesboogie.com`
- ADMS Device Host (HTTP port 80 only): `http://adms.jamesboogie.com`
- VPS Reverse Proxy Network: `proxy_net` (existing `reverse_proxy` Nginx container in `/srv/reverse-proxy`)

## Automated & Live Container Verification Results

| Check | Status | Real Evidence |
| --- | --- | --- |
| Clean production build (`npm run build`) | PASS | Exit 0, 22 routes (21 dynamic + `/_not-found`) |
| Docker multi-stage build (`migrator` + `runner`) | PASS | Exit 0, context 907 KB (`.dockerignore` active) |
| Fresh DB migration (`migrate` service) | PASS | `p5-migrate` exited 0 (`prisma migrate deploy`) |
| App container health (`HEALTHCHECK`) | PASS | `APP_HEALTHY=True`, `p5-app Up (healthy)` |
| Port exposure (`docker compose ps`) | PASS | Zero host ports published (`3000/tcp`, `5432/tcp` internal only) |
| Uploads volume permissions (`/data/uploads`) | PASS | `uid=1001(nextjs)`, `drwxr-xr-x nextjs nodejs`, `UPLOADS_WRITABLE_OK` |
| Admin bootstrap CLI (`create-admin`) | PASS | Created `admin@jamesboogie.com` inside `migrate` container (min 12-char password) |
| Public `/api/health` minimal payload | PASS | `HEALTH: 200 {"status":"ok"}` (no device/uptime leak) |
| Production security headers (`HEAD /login`) | PASS | `Content-Security-Policy` (no `unsafe-eval`, `frame-ancestors 'none'`), `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` |
| Direct auth endpoint lockout (`/api/auth/sign-in/email`) | PASS | 6 wrong attempts returned `401,401,401,401,401,429` |
| VIEWER RBAC isolation (payroll, raw logs, exports) | PASS | Verified by `tests/p1-security.test.ts` + `tests/auth-actions.test.ts` |
| ADMS handshake (no HTTPS redirect) | PASS | `ADMS_HANDSHAKE: 200 GET OPTION FROM: GED7250300628` |
| ADMS ATTLOG ingestion | PASS | `ADMS_ATTLOG: 200 OK` |
| Live SSE TAP delivery | PASS | Verified by `tests/p2-adms-hardening.test.ts` (`/api/live/stream`) |
| Excel XLSX & BIFF8 XLS export (100% golden match) | PASS | Verified by `tests/export.test.ts` + `tests/golden.test.ts` |
| Encrypted backup & restore drill | PASS | Created `absensi_*.sql.gz.enc` (AES-256-CBC PBKDF2) -> `RESTORE DRILL PASS: employee=0, user=0` |
| ESLint, TypeScript, Full Test Suite | PASS | `npm run lint` 0 errors, `npx tsc --noEmit` 0 errors, `npm test` 24/24 files (128/128 tests) |

## Accepted Risks (Explicitly Approved by Owner)

1. **Payroll UI & Plaintext `bankAccount` for ADMIN/HR:** Per owner decision, `PayrollView.tsx` and the WhatsApp copy -> DB save workflow remain unchanged; `bankAccount` is stored plaintext for ADMIN/HR convenience and stripped (`null`) for `VIEWER`.
2. **Single-Container SSE Broker (`globalThis`):** Suitable for single-VPS Docker deployment (`absensi-app`); horizontal multi-replica scaling would require Postgres `LISTEN/NOTIFY` or Redis pub/sub.
3. **Transitive Non-Runtime Audit Advisories:** Prisma CLI (`effect`) and `exceljs` (`uuid@8`) advisories are tracked in CI (`npm audit` informational) and not reachable from untrusted input at runtime.

## Final On-VPS Cutover Steps (Run on `srv983955`)

1. Push local `master` branch to GitHub.
2. On VPS: `cd /srv && git clone <repo-url> hris && cd /srv/hris`.
3. Create `.env` from `.env.example` with fresh secrets generated via `openssl rand -base64 48`.
4. Run `docker compose up -d --build` and verify `docker compose ps` shows only internal `3000/tcp` and `5432/tcp`.
5. Run `docker compose run --rm -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... migrate sh -c "npm run create-admin"`.
6. Copy `deploy/nginx/hris.jamesboogie.com.conf` into `/srv/reverse-proxy`, issue SSL cert for `hris.jamesboogie.com`, and reload `reverse_proxy`.
7. Verify from outside VPS:
   - `curl -I https://hris.jamesboogie.com/login` (confirms HTTPS + security headers)
   - `curl -i "http://adms.jamesboogie.com/iclock/cdata?SN=GED7250300628&options=all&language=69&pushver=2.4.1"` (confirms HTTP 200 without HTTPS redirect)
   - Confirm port scan shows only 80/443 (and SSH) open publicly.
8. Point physical ZKTeco/Solution terminal to `adms.jamesboogie.com` port `80` and verify live tap appears on Papan Utama.
