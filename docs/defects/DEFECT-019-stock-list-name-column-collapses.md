# DEFECT-019 — Owner stock list: the name column collapses to 0 px at 1024 and the page overflows at 390

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-126 |
| **Surface** | web `/pos/stock` (manager / owner layout) · **Severity** Medium |
| **Found** | 2026-12-12 · kj (Claude Code) · manual test (BRIEF-118 QA, finding F-1) |
| **Should have been caught at** | audit (BRIEF-102 U2) — BRIEF-102 added a column to this table, but no screen AC covered the manager list at 1024, so no screenshot showed it (Dry Run check D: sizes per screen) |

## 1. Summary
Expected: the owner / manager stock list keeps the item names readable and truncated at 1024, the minimum desk size, and is usable at 390 (CD-16 *Behaviour decisions*: "min size 1024 desk / 360 phone (390 drawn) · names truncate in table").

Actual: at 1024 no row shows a name. The header reads "ชื่อหมวด", and the name link (the only way into the editor) is 0 px wide, so it can't be clicked. At 390 the table is clipped and the page is 610 px wide. The staff (bar) list at 1024 is fine.

## 2. Steps to reproduce
1. Live stack, owner demo login.
2. `POST /api/inventory/items` Gin (A, ml, ขวด 700, opening 700, cost 1).
3. Open `/pos/stock` at 1024 × 800, then at 390 × 844.

## 3. Evidence
- QA report `docs/quality/qa/QA-BRIEF-118-stock.md` F-1.
- Name link width by viewport: 1440 → 352 px · 1280 → 192 px · 1180 → 92 px · **1024 → 0 px**. At 1024 the table is 928 px inside an 888 px wrapper.
- Shots: `C02-list-1024.png`, `D5-list-owner-1024.png`, `REPRO-F1-owner-390.png` (BRIEF-118 worktree `.field-kit/proof/qa/shots/`).

## 4. Root cause
`app/frontend/src/app/pos/stock/_components/StockTable.tsx:17-36` uses `md:table-fixed`, and every column except ชื่อ has a fixed width:

| Column | Class | Width |
|---|---|---|
| หมวด | `w-44` | 176 px |
| คงเหลือ | `md:w-44` | 176 px |
| ภาชนะที่เปิดอยู่ | `md:w-80` | 320 px |
| สถานะ | `md:w-28` | 112 px |
| ปิดขายเมื่อหมด | `w-36` | 144 px |
| **Total** | | **928 px** |

The ชื่อ column gets what is left of the wrapper, which is nothing at 1024 (888 px after the rail and padding). BRIEF-102 P-6 added the 320 px "ภาชนะที่เปิดอยู่" column (commit `7a2f1ac`) to a table that BRIEF-099 had sized without it. At 390 the extra column widens the auto-layout table, and the known shell header overflow adds to it.

## 5. Fix options
- **A (chosen by Field, in session, 2026-12-12: "pick A"):** below `xl` (1280), hide หมวด and ปิดขายเมื่อหมด (they are also in the row's sub-line and the editor), narrow ภาชนะที่เปิดอยู่ to `w-64`, and give ชื่อ a `min-w-40`. At < 768 render cards (CD-16 `list · 390`), as the loss and count screens do. One web brief; screenshots at 1024 and 390.
- **B:** keep the table, make the wrapper scroll sideways at 1024 with a sticky name column. Cheaper, but a desk screen that scrolls sideways at its minimum size goes against CD-16.
