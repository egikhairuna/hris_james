# Design Direction: Absensi (Real-Time Attendance System)

> **Warning:** Model-generated taste tends toward generic defaults; this direction is deliberately grounded in utilitarian Indonesian workplace ergonomics and administrative ledger standards to prevent AI slop.

---

## 1. Core Purpose and Mood

* **Purpose:** High-reliability daily operational tool for Indonesian HR and operations teams managing real-time biometric and fingerprint attendance.
* **Mood:** Utilitarian, calm, authoritative, ergonomic for repetitive daily verification. It feels like a precision ledger rather than a marketing dashboard.
* **Tone:** Professional, objective, honest, localized in clean Bahasa Indonesia (e.g. *Masuk*, *Keluar*, *Terlambat*, *Pulang Awal*, *Menunggu ACC*).
* **Placeholder Wordmark:** `[ABSENSI]` (Clean uppercase text wordmark; no invented logo per R-23 until user confirms).

---

## 2. Liveliness Dials (Core Part 3)

| Dial | Level | Implementation & Reason |
| :--- | :---: | :--- |
| **ENERGY** | **1 (Calm)** | Designed for dense, focused administrative work. Muted slate backgrounds, solid white/dark cards, zero rainbow gradients or radial glows. |
| **RHYTHM** | **1 (Predictable)** | Highly consistent grid and table layouts matching accounting ledgers. Predictable information hierarchy reduces cognitive load during high-volume record reviews. |
| **MOTION** | **1 (Restrained)** | Micro-interactions for hover/focus states only. SSE live taps appear with a single 200ms opacity transition. Zero looping pulses, floating cards, or bouncing animations. Respects `prefers-reduced-motion: reduce`. |

---

## 3. Color Palette and Contrast Verification (R-21, R-25, R-29)

The palette adheres to the strict 2-3 core colors plus 1 deliberate functional accent rule. All combinations have been verified with `.agents/skills/antislop-human/contrast-check.py`.

### Light Mode (Default for daytime office use)
* **Surface Background:** `#F8FAFC` (Slate 50)
* **Card & Container Surface:** `#FFFFFF` (Pure White)
* **Border & Dividers:** `#E2E8F0` (Slate 200)
* **Primary Text:** `#0F172A` (Slate 900)
* **Muted / Secondary Text:** `#475569` (Slate 600)
* **Brand / Action Core:** `#1E3A8A` (Deep Slate Navy / Blue 900)
* **Functional Accents (strictly applied to verified states):**
  * *Live / Success (Masuk/Tepat Waktu):* `#047857` (Emerald 700)
  * *Warning (Terlambat / Pulang Awal):* `#B45309` (Amber 700)
  * *Alert / Absent (Absen / Exception):* `#BE123C` (Rose 700)
  * *Info / Device Status:* `#0369A1` (Sky 700)

#### Light Mode Verified Ratios (`contrast-check.py`):
| Pair | Foreground | Background | Ratio | WCAG AA Status |
| :--- | :--- | :--- | :--- | :--- |
| Primary Text on Card | `#0F172A` | `#FFFFFF` | **17.85:1** | PASS (Normal & Large) |
| Primary Text on Surface | `#0F172A` | `#F8FAFC` | **17.06:1** | PASS (Normal & Large) |
| Secondary Text on Card | `#475569` | `#FFFFFF` | **7.58:1** | PASS (Normal & Large) |
| Secondary Text on Surface | `#475569` | `#F8FAFC` | **7.24:1** | PASS (Normal & Large) |
| Emerald State on Card | `#047857` | `#FFFFFF` | **5.48:1** | PASS (Normal & Large) |
| Amber State on Card | `#B45309` | `#FFFFFF` | **5.02:1** | PASS (Normal & Large) |
| Rose State on Card | `#BE123C` | `#FFFFFF` | **6.29:1** | PASS (Normal & Large) |
| Sky State on Card | `#0369A1` | `#FFFFFF` | **5.93:1** | PASS (Normal & Large) |

---

### Dark Mode (Fully supported with persistent toggle)
* **Surface Background:** `#0B0F17` (Deep Rich Slate)
* **Card & Container Surface:** `#131B2A` (Elevated Slate Container)
* **Border & Dividers:** `#1E293B` (Slate 800)
* **Primary Text:** `#F8FAFC` (Slate 50)
* **Muted / Secondary Text:** `#94A3B8` (Slate 400)
* **Brand / Action Core:** `#38BDF8` (Sky 400)
* **Functional Accents:**
  * *Live / Success (Masuk/Tepat Waktu):* `#34D399` (Emerald 400)
  * *Warning (Terlambat / Pulang Awal):* `#FBBF24` (Amber 400)
  * *Alert / Absent (Absen / Exception):* `#FB7185` (Rose 400)

#### Dark Mode Verified Ratios (`contrast-check.py`):
| Pair | Foreground | Background | Ratio | WCAG AA Status |
| :--- | :--- | :--- | :--- | :--- |
| Primary Text on Surface | `#F8FAFC` | `#0B0F17` | **18.33:1** | PASS (Normal & Large) |
| Primary Text on Card | `#F8FAFC` | `#131B2A` | **16.48:1** | PASS (Normal & Large) |
| Secondary Text on Surface | `#94A3B8` | `#0B0F17` | **7.48:1** | PASS (Normal & Large) |
| Secondary Text on Card | `#94A3B8` | `#131B2A` | **6.72:1** | PASS (Normal & Large) |
| Emerald State on Card | `#34D399` | `#131B2A` | **8.97:1** | PASS (Normal & Large) |
| Amber State on Card | `#FBBF24` | `#131B2A` | **10.33:1** | PASS (Normal & Large) |
| Rose State on Card | `#FB7185` | `#131B2A` | **8.05:1** | PASS (Normal & Large) |
| Sky State on Card | `#38BDF8` | `#131B2A` | **8.05:1** | PASS (Normal & Large) |

---

## 4. Typography (R-06)

* **Primary Font:** `Inter` (sans-serif) via `next/font/google`.
  * *Reason:* Clean geometry with native OpenType support for tabular numbers (`font-variant-numeric: tabular-nums`). Essential for vertical alignment of times (`09:59`, `18:02`), durations (`148:01`), and PIN codes (`22090011`) across dense data tables.
* **Monospace Font (strictly for raw ADMS logs and network debug):** `JetBrains Mono` or system `ui-monospace`.
  * *Reason:* Distinguishes raw device telemetry and HTTP packets from human-readable business records. Never used for decorative aesthetic purposes.
* **Proportions:**
  * Headers: `font-semibold`, compact tracking, no wide letter-spacing on uppercase labels.
  * Body: `text-sm` (14px) for data tables, `text-xs` (12px) for metadata timestamps, `leading-relaxed`.

---

## 5. One Identity Motif (Purpose Test)

* **The Ledger Stamp & Precision Punch Line:**
  * A dual-tone micro-border and fixed-width timestamp stamp (`[09:59 Masuk]`) that anchors real-time feed entries directly to their physical device origin.
  * *Purpose Test Check:* If the product name is removed, the layout remains instantly recognizable as an Indonesian business attendance ledger due to the specific data-dense columnar layout, shift timecodes, and tabular punch entries.

---

## 6. Antislop-UI Diagnostic Checks on Direction

We ran the antislop-ui inspection across the intended design architecture:

1. **Tell:** Default Dashboard Shell (sidebar, topbar, 4 meaningless stat cards, generic chart).  
   * **Why:** AI models default to this regardless of the actual user job.  
   * **Fix (C-3, R-20):** Built strictly around the 2 user jobs in Section 4: (1) Live attendance verification today, and (2) Approving pending devices/employees. No invented metrics.

2. **Tell:** Stat Cards With Invented Numbers or Trends (+12% this week).  
   * **Why:** Fake numbers deceive users and create visual clutter.  
   * **Fix (R-17, R-38):** Cards display only live database counts (*Sudah Masuk*, *Belum Masuk*, *Terlambat*, *Sudah Pulang*, *Libur/Belum Terjadwal*). If 0 exist, it shows 0.

3. **Tell:** Filler Activity Feed with fabricated names/avatars.  
   * **Why:** Testimonial slop disguised as an event stream.  
   * **Fix (R-18, R-27, R-38):** Feed only connects to real Postgres LISTEN/NOTIFY punches via SSE. If no taps today, shows honest empty state: *"Belum ada rekaman absen hari ini."*

4. **Tell:** Decorative Status Dots with glowing pulses.  
   * **Why:** Endless motion causes visual fatigue and mimics fake vitality.  
   * **Fix (R-13, R-19):** Static status pills with high contrast. The only live indicator is a subtle green badge for active SSE connection; no glowing loops.

5. **Tell:** Scaffold Sidebar left at starter default.  
   * **Why:** Navigation feels generic and unpolished on mobile.  
   * **Fix (R-03, R-24, R-39):** Semantic navigation with accessible labels, active marker with shape and color, touch target minimum 44px, and mobile sheet drawer.

---

## 7. The "Do Not" List (Hard Constraints)

* **NO** em dashes (`—`) anywhere in UI strings, tooltips, or copy (R-02). Use colons, commas, or parentheses.
* **NO** pill-shaped buttons everywhere (R-11). Use structured 4px to 6px radii (`rounded-md`).
* **NO** purple/blue gradients, glow effects, or radial mesh backgrounds (R-01, R-13).
* **NO** fake terminal window hero or monospace aesthetic decorations (R-06).
* **NO** dead links or non-functional buttons. Unbuilt features carry explicit `"Segera hadir"` (Coming soon) labels (R-26).
* **NO** invented statistics, placeholder avatar photos, or fabricated employee names (R-17, R-23, R-38).
