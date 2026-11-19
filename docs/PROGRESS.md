# Progress Tracker: Absensi

## Current Milestone
* **Milestone:** M0 (Foundations, Architecture, and App Shell)
* **Status:** Section 0 Plan and Design Direction Complete (Awaiting User Approval before application code)

---

## Done Items
1. Initialized Git repository and created root `.gitignore` ensuring `reference/` (which holds sensitive employee data) is permanently excluded from version control.
2. Loaded antislop rules and announced session mode: `antislop active: during (session override)`.
3. Executed script-based inspection of `reference/1_StandardReport.xls` across all 11 sheets and extracted exact row, column, header, and format specifications.
4. Created `docs/export-spec.md` with complete sheet layouts and column mappings.
5. Generated `DESIGN.md` following the antislop-ui guidelines; ran `.agents/skills/antislop-human/contrast-check.py` on all proposed light and dark color pairs (all verified >= 5:1 contrast, exceeding WCAG AA).
6. Created `docs/design-decisions.md` skeleton with written one-line reasons per R-31.
7. Produced `docs/PLAN.md` with detailed milestone breakdowns, assumptions, and decisive questions.

---

## Next Item
* **Task M0.5:** Wait for user approval of `DESIGN.md` and `docs/PLAN.md`. Upon approval, declare the one-line Design Read (`dial ENERGY 1 / RHYTHM 1 / MOTION 1`) and scaffold Next.js App Router project inside the workspace.

---

## Decisions Made
1. **Dials:** ENERGY 1 / RHYTHM 1 / MOTION 1 selected for a calm, predictable, utility-first administrative attendance ledger.
2. **Typography:** Primary font `Inter` selected for its OpenType tabular numbers (`tabular-nums`) to ensure strict columnar alignment in dense attendance tables without jitter.
3. **Palette & Contrast:** Slate neutral base with high-contrast functional accents (Emerald for on-time, Amber for late/early, Rose for absent). Verified with `contrast-check.py` with zero eyeballing.
4. **Excel Export Strategy:** ExcelJS for modern styled `.xlsx` reports and SheetJS for legacy BIFF8 `.xls` reports, driven deterministically by `AttendanceDay` records.

---

## Assumptions
1. PostgreSQL with UTC timestamps (`timestamptz`) will store all business timestamps; business dates will be evaluated in the `Asia/Jakarta` (WIB, UTC+7) timezone.
2. Device push protocol `/iclock/*` will be handled on a dedicated HTTP endpoint/subdomain without forced HTTPS redirect, protecting compatibility with legacy terminals.
3. Biometric templates (`FP`, `FACE`, `BIOPHOTO`) from the device will be immediately acknowledged and discarded in strict compliance with Indonesian personal data protection law (UU PDP).
4. Overtime calculation is default OFF (matching the sample report where 21:00+ punches yield 0:00 overtime) and requires an explicit approved record when enabled.

---

## Open Questions for User
1. **Authentication:** Do you prefer **Better Auth** (recommended for clean Prisma integration and TypeScript-first session handling) or **Auth.js / NextAuth v5**?
2. **Device Host Routing:** For production deployment, do you plan to use a dedicated subdomain (e.g. `adms.yourdomain.com`) without HTTPS redirect in Caddy, or a dedicated port (e.g. `:8080`)?
3. **Reference Target Clarification:** In `StandardReport.xls`, column `AFL (Hari)` is 0 for all employees. What is the business definition of AFL in your organization? (Will remain 0 until defined).
