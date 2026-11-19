# Design Decisions Log

> **Rule R-31:** Every major visual, layout, type, and component decision must have a written one-line reason. If the reason cannot be written in one line, the decision is not valid and must be revisited.

---

## 1. Palette & Theme Decisions
* **Decision (Light surface `#F8FAFC` & card `#FFFFFF`):** High contrast neutral foundation suited for daytime administrative office use without visual fatigue.
* **Decision (Dark surface `#0B0F17` & card `#131B2A`):** Deep slate tone preventing glare while preserving 16+:1 text contrast ratios for dim environments.
* **Decision (Brand Core `#1E3A8A` / `#38BDF8`):** Authoritative slate navy communicating stability and official record integrity.
* **Decision (Status Accents Emerald `#047857`, Amber `#B45309`, Rose `#BE123C`):** Strict semantic association with time status (ontime, late/early, absent) with verified >= 5:1 contrast against white surfaces.

## 2. Typography Decisions
* **Decision (Primary Typeface `Inter`):** Native OpenType tabular numerals (`tabular-nums`) keep multi-digit times, dates, and PINs aligned without horizontal jitter.
* **Decision (Monospace `JetBrains Mono` / `ui-monospace`):** Reserved exclusively for raw ADMS device payloads and network telemetry to clearly separate raw machine bytes from human data.
* **Decision (Type Scale `text-xs` to `text-lg`):** Compact administrative scale maximizing scanability in dense attendance matrices without unnecessary page-length ballooning.

## 3. Layout & Structure Decisions
* **Decision (Navigation Shell):** Collapsible sidebar on desktop with icon+label groupings and bottom-sheet drawer on mobile to protect the 44px minimum tap target.
* **Decision (Live Board Layout):** Primary focal point is today's punch ledger and pending device warnings; top stat counts reflect real database counts only.
* **Decision (Table Architecture):** Horizontally scrollable container with sticky first columns (PIN and Name) to guarantee readability on mobile viewports (375px) without breaking page container bounds.

## 4. Component & Motion Decisions
* **Decision (Dials ENERGY 1 / RHYTHM 1 / MOTION 1):** Utility-first admin tool requires predictable rhythm, zero decorative motion, and calm, un-distracted focus.
* **Decision (Real-time Tap Ingestion Motion):** 200ms opacity fade for incoming punches gives subtle visual confirmation without disrupting table scanning.
* **Decision (Border Radius `rounded-md` 6px):** Deliberate structured radius provides modern polish while strictly avoiding toy-like pill shapes across inputs and cards.
