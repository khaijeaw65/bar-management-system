# DR-060 — Two different `SeatTile` components collide when BRIEF-074 merges `main`

> Renumbered DR-056 → DR-059 → DR-060 on 2026-12-12: `main` took DR-056 (BRIEF-114, stock claim) and DR-059 (BRIEF-117, shift payment check); DR-058 is BRIEF-116's. Content unchanged. Field OK, in session.

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | methee (Claude Code, Opus 5.5) · 2026-12-12 |
| **Brief / Feature** | `BRIEF-074` (code map row `src/components/table/SeatTile.tsx` — "BRIEF-062 reuses it") · `BRIEF-062` (merged, PR #179) |
| **Category** | Brief deviation |

## Context
BRIEF-074 passed its round-4 audit at `22bc1ee9`. Before shipping, `main` must be merged in, because
it changed files this branch also changes. BRIEF-062 (tables tab) has merged into `main` meanwhile, and it
created its own `src/components/table/SeatTile.tsx` at the same path. Git reports an "add/add" conflict:
both branches created the file, with different content.

The two tiles are different components, not two edits of one:

| | BRIEF-074 tile (this branch) | BRIEF-062 tile (`main`) |
|---|---|---|
| Design | CD-14 seat-sheet / CD-08 R4 compact, 72 px, 3 per row | CD-08 §8 grid tile: table 104 px (2/row), counter 84 px (3/row) |
| Props | `label`, `visitId`, `onPressSeated(visitId, label)` | `seat: TableSummary`, `onPress(seat)` |
| Content | label + "มีแขก" / "ให้ POS เปิด" | label + guest name + call reason (accent skin) or item count / "ว่าง" |
| Used by | `SeatSheet` (order entry) | tables tab `SeatGrid` |

BRIEF-074's code map says the tile is shared with BRIEF-062, but BRIEF-062 shipped its own. Merging needs one
file at that path, so that row cannot be met as written. The other conflicts are mechanical and need no
decision: `lib/api/tables.ts` (keep 062's `acknowledgeCall` + the shared `getTables`), `mocks/tables.ts`
(keep 062's fixture, which 074's seat sheet can read), `OrderCard.tsx` (062's `TicketStatusChip` + 074's
O7 font tokens), `docs/BACKLOG.md`, `docs/lessons.md`.

## Options

### Option A — Keep 062's `SeatTile`; move 074's compact tile into order entry *(familiar baseline)*
- **Pros / Cons:** no change to the shipped tables tab; each screen keeps the design it was approved with; a
  file move only / two seat-tile components instead of the one the brief planned.
- **Under the hood:**
  1. `components/table/SeatTile.tsx` = `main`'s version, untouched.
  2. 074's tile moves to `components/order-entry/SeatPickTile.tsx` (same code, renamed); `SeatSheet` imports it.
  3. 074's `SeatTile` test moves with it; 062's tests stay.
  - **Transaction boundary:** none (UI only).
  - **Failure & cleanup:** a failed merge leaves the branch unchanged (`git merge --abort`); nothing on the server.

### Option B — One `SeatTile` with a `compact` variant
- **Pros / Cons:** one component, as the brief planned / reopens 062's merged, audited tile and its tests;
  the two designs share little (props, sizes, content), so the variant is mostly two branches in one file.
- **Under the hood:**
  1. `SeatTile` takes `seat: TableSummary` (062's props) + `variant: 'grid' | 'compact'`.
  2. `compact` renders 074's 72 px label + state; `grid` stays 062's.
  3. `SeatSheet` passes `variant="compact"`; 062 and 074 tile tests both run against the merged file.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** as A.

### Option C — Seat sheet uses 062's tile as is
- **Pros / Cons:** one component, no new code / changes the approved CD-14 seat sheet (104/84 px, 2 per row for
  tables, guest names and call reasons in the picker); 074's O2 proof and ACs on the sheet would need re-shooting.
- **Under the hood:**
  1. Delete 074's tile; `SeatSheet` maps `onPress(seat)` → `seat.currentVisit` → `router.push`.
  2. Locked-seat text "ให้ POS เปิด" is gone (062 shows "ว่าง").
  - **Transaction boundary:** none.
  - **Failure & cleanup:** as A.

## Recommendation
Option A: it is a file move inside BRIEF-074's own code. Both approved designs stay as built and audited, and
neither 062's merged code nor the CD-14 look changes. The cost is two small tile components where the brief
planned one; they already differ in size, props and content, so sharing them would mainly add a variant switch.

## If Approved — Locks
`BRIEF-074` code map: `src/components/table/SeatTile.tsx` → `src/components/order-entry/SeatPickTile.tsx` (seat
sheet only); `components/table/SeatTile.tsx` belongs to BRIEF-062's tables grid.

---

## Decision — Field only
**Decision:** Approved: A — keep BRIEF-062's `components/table/SeatTile.tsx` untouched; move
BRIEF-074's compact tile to `components/order-entry/SeatPickTile.tsx` (same code, renamed),
used by `SeatSheet` only.
**Why:** a file move inside BRIEF-074's own code; 062's merged, audited tile and the CD-14 seat
sheet stay as approved. The two tiles differ in size, props and content, so one shared tile
would mostly add a variant switch. No locked BRIEF-074 test references SeatTile (lock 71896ba).
If a locked test fails after the main merge (e.g. tables fixture shape), stop and ask —
test edits need `Approved-by: Field (e2e-change)`.
**Date:** 2026-12-12 — Field, in session.
