# DEFECT-024 — At 390 the กำไรต่อเมนู table hides every menu name

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web POS — `/pos/reports/pnl/items` at 390 · **Severity** Low (S3 — layout; the owner cannot tell which row is which on a phone) |
| **Found** | 2026-12-13 · BRIEF-138 QA pass (Claude Code) · audit · finding F-1 |
| **Should have been caught at** | e2e — BRIEF-135 AC 6 / `finance-pnl-items.spec.ts` 390 case checks columns and overflow but not that the name cell has width; screenshot `AC6-items-390.png` was taken with a different fixture |

## 1. Summary
Expected: on a phone the table shows name, sold, profit and margin (`ItemsTable.tsx` comment, board IT.cols; BRIEF-135 AC 5 / 6). Actual: at 390 the เมนู column is 12 px wide; the name renders at width 0, the header "เมนู" overlaps "ขาย", and each row shows only numbers (a no-recipe row only its "ไม่มีสูตร" badge). At 1280 the column is 582 px and fine.

## 2. Steps to reproduce
1. Fresh DB: `migration:run`, `seed:venue`, `seed:menu`.
2. Owner: open a visit, order ช้างดราฟต์ ปกติ ×1 (and ค่าเปิดขวด ×1).
3. Open `/pos/reports/pnl/items` at a 390 × 844 viewport.

## 3. Evidence
QA-BRIEF-138 F-1: cell widths `12:เมนู | 64:ขาย (แก้ว) | 0:รายได้ | 0:ต้นทุน/แก้ว | 96:กำไรรวม | 80:margin`; `REPRO-items-390.png`, `C12-items-390.png`, `REPRO-items-1280.png` (in `.worktrees/BRIEF-138/.field-kit/proof/qa/shots/`).

## 4. Root cause
`app/frontend/src/app/pos/reports/pnl/items/_components/ItemsTable.tsx:10-18`: a `w-full table-fixed` table in a ~252 px card gives the fixed phone columns `w-16` + `w-24` + `w-20` (240 px), leaving ~12 px for the name. Not DEFECT-023 (`<main>` is 302 px and correct).

## 5. Fix options
- **A (recommended):** below `md`, narrower number columns (e.g. `w-12` / `w-20` / `w-16`) and `min-w-0` + truncate on the name, or stack the name above the figures in one cell (as BRIEF-134's expense rows do at 390).
- **B:** below `md`, render cards instead of a table (name line + three figures).
- **C:** accept until DEFECT-023's phone shell work.
