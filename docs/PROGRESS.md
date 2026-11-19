# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M0 (Foundations, Architecture, and App Shell)
* **Status:** COMPLETED (Awaiting user "continue" to begin Milestone M1)

---

## Done Items
1. **Section 0 Requirements:**
   - Initialized Git repository with strict `.gitignore` permanently excluding `reference/` (which holds sensitive employee personal data).
   - Loaded antislop rules and announced session mode: `antislop active: during (session override)`.
   - Inspected all 11 sheets of `reference/1_StandardReport.xls` programmatically via script.
   - Authored `docs/export-spec.md` with full sheet layouts and column matrices.
   - Generated `DESIGN.md` following antislop-ui guidelines; ran `contrast-check.py` on all color pairs in light and dark modes (all >= 5:1).
   - Created `docs/design-decisions.md` skeleton with written one-line reasons per R-31.
   - Authored `docs/PLAN.md` with phased implementation plan and assumptions.
   - User reviewed and approved Section 0 deliverables.
2. **Milestone M0 Execution:**
   - Declared Design Read: `dial ENERGY 1 / RHYTHM 1 / MOTION 1`.
   - Scaffolded Next.js App Router project with TypeScript strict, Tailwind CSS, and ESLint.
   - Configured Docker development environment (`docker-compose.yml` with PostgreSQL 16).
   - Designed comprehensive Prisma schema with `timestamptz` and string IDs, and generated committed initial SQL migration in `prisma/migrations/20261119000000_init/migration.sql`.
   - Configured Better Auth with Prisma adapter and argon2id password hashing.
   - Created centralized Indonesian UI dictionary (`src/lib/i18n/id.ts`) with 0 em dashes (verified by automated test).
   - Implemented structured logging with `pino` (`src/lib/logger.ts`) and health check endpoint (`/api/health`).
   - Built ergonomic, responsive App Shell: semantic collapsible sidebar, mobile drawer with Escape-to-close, working Light/Dark theme toggle with persistent state, header with real-time SSE badge, and live board shell.
   - Set up Vitest test suite with 6 passing tests covering env schema, argon2id hashing, and R-02 em dash scanning.
   - Completed Next.js production build with 0 compilation errors across all 12 routes.
   - Verified HTTP Status 200 on all 9 application routes.
   - Authored and verified `docs/delivery-gate-M0.md`.

---

## Next Item
* **Milestone M1:** ADMS capture mode + simulator + device registry/approval + raw request viewer.
  - Implement `/iclock/cdata`, `/iclock/getrequest`, `/iclock/devicecmd` route handlers in capture mode.
  - Create `scripts/simulate-device.ts` to replay handshake and punches against localhost.
  - Build device registry UI to review and approve `PENDING_DEVICE` terminals.

---

## Decisions Made
1. **Dials:** ENERGY 1 / RHYTHM 1 / MOTION 1 held consistently across all views.
2. **Typography:** `Inter` font stack with tabular numbers for timestamps and matrices; `JetBrains Mono` reserved for raw telemetry.
3. **Database Driver:** `@prisma/adapter-pg` with `pg` connection pool integrated with Prisma 7 and Better Auth.
4. **Offline Resilience:** System fonts with Inter fallback configured to ensure Next.js builds run without external network font fetch failures.
5. **Navigation:** Real routes created for all 9 Section 4 modules with clear milestone indicators, preventing 404s and dead links.

---

## Assumptions
1. PostgreSQL with UTC timestamps will store all business timestamps; business dates will be evaluated in `Asia/Jakarta` (WIB, UTC+7).
2. Device push protocol `/iclock/*` will be handled on a dedicated HTTP endpoint/subdomain without forced HTTPS redirect.
3. Biometric templates (`FP`, `FACE`, `BIOPHOTO`) from the device will be immediately acknowledged and discarded in strict compliance with Indonesian personal data protection law (UU PDP).
4. Overtime calculation is default OFF (matching the sample report) and requires an explicit approved record when enabled.

---

## Open Questions for User
1. **Device Host Routing:** For production deployment, do you plan to use a dedicated subdomain (e.g. `adms.yourdomain.com`) without HTTPS redirect in Caddy, or a dedicated port (e.g. `:8080`)?
2. **Reference Target Clarification:** In `StandardReport.xls`, column `AFL (Hari)` is 0 for all employees. What is the business definition of AFL in your organization? (Will remain 0 until defined).
