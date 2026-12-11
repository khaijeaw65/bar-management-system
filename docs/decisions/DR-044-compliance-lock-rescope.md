# DR-044 — Compliance lock becomes a reminder, not a block

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-11 |
| **Brief / Feature** | `docs/features/compliance-lock/` (P1 PROPOSED) · `docs/schema.sql` §16 + `venue`, `menu_category`, `menu_item`, `modifier_option` · thesis ER / data dictionary |
| **Category** | Flow/Architecture · Data |

## Context
`compliance-lock` (DR-031 Must #5) was designed as a hard block: outside sale hours or on a no-sale day, alcohol is greyed out on every surface with no override (R2, invariant I-1). Field stated on 2026-12-10 that the system cannot block sales: on a closed or ban day the bar can still be used privately (owner's friends drinking), so a hard lock does not match how the bar works. The schema rows for this feature are still PROPOSED and block a final ER / data dictionary for the thesis. The design waited for the advisor's K1 legal advice; a reminder-only design no longer needs that answer to build.

Related: ml-insight R17 (Confirmed) already keeps Thai holidays + alcohol-ban days in a versioned CSV per year (`app/ml/calendar/`), refreshed from thailandformats.com.

## Options

### Option A — Keep the hard lock (as designed)
- **Pros / Cons:** strongest legal story / contradicts Field's 2026-12-10 statement; still blocked on K1; staff need a workaround the system forbids.
- **Data:** unchanged — `no_sale_day`, `venue.alcohol_sale_start/end`, `is_alcohol` ×2, `menu_category.no_sale_day_only`.

### Option B — Reminder mode *(recommended)*
- **Pros / Cons:** matches real use, no K1 dependency, keeps the Thai-bar differentiator, one holiday source shared with ML / no system guarantee of legal compliance — the owner stays responsible.
- **Behaviour:**
  1. Sale hours (`venue`) and the ban-day calendar stay, defaults from law + the yearly preset; owner can edit.
  2. Outside hours / on a ban day: POS + staff app show a banner and an "แอลกอฮอล์" tag on alcohol items — ordering still works, no override step, nothing extra logged.
  3. Guest QR menu hides alcohol items in those windows (the only unattended surface).
  4. Ban-day vs normal-day revenue report stays (R4).
- **Data:**
  - `no_sale_day` → **`alcohol_ban_day (id, date UNIQUE, name, source 'preset'|'owner', active, audit cols)`** — preset rows loaded from the same `th_holidays_<year>.csv` (`alcohol_ban = true` rows) by the seed, so app and ML share one file.
  - keep `venue.alcohol_sale_start`, `alcohol_sale_end`; keep `is_alcohol` on `menu_item` and `modifier_option` (also an ML feature: alcohol share).
  - drop `menu_category.no_sale_day_only` — the owner can toggle a mocktail category's availability by hand; saves one rule on every menu query.
  - **Transaction boundary:** none new (read-only checks at menu render).
  - **Failure & cleanup:** calendar missing for a year → no banner, sales unaffected.

### Option C — Drop the feature
- **Pros / Cons:** least work / loses a DR-031 Must and a Thai-specific thesis point; guest QR could sell alcohol at 03:00 with no warning.
- **Data:** remove all §16 rows and the five columns.

## Recommendation
Option B. It keeps what helps the owner (a reminder and an unattended guest surface that follows the hours) without blocking real use, unblocks the schema for the thesis now instead of waiting for K1, and reuses the ML holiday CSV so there is one calendar. Trade-off: the system no longer *guarantees* compliance; the thesis should state this as a deliberate choice.

## If Approved — Locks
- `compliance-lock` requirements: R2 → reminder + guest-QR hide; I-1 rewritten to "guest QR never shows alcohol outside sale hours or on an alcohol-ban day"; R4 drops the no-sale-day menu; Q1 (K1) no longer blocks briefs.
- `docs/schema.sql` §16: `no_sale_day` → `alcohol_ban_day` (columns above); `menu_category.no_sale_day_only` removed; the four other columns lose their PROPOSED marks. Schema / ERD edit needs Field's OK on the exact diff.

---

## Decision — Field only
**Decision:** Approved: Option B
**Why:** the bar can still be used on closed / ban days; a reminder fits real use and unblocks the schema for the thesis
**Date:** 2026-12-11 (Field, in session — recorded by Cowork)
