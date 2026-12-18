# DEFECT-025 — The กำไรต่อเมนู footer says items add up to P&L revenue, but charge items never appear there

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web POS — `/pos/reports/pnl/items` footer · **Severity** Low (S3 — copy; a number on screen contradicts the P&L) |
| **Found** | 2026-12-13 · BRIEF-138 QA pass (Claude Code) · audit · finding F-2 (SPEC) |
| **Should have been caught at** | Dry Run (BR-3) of BRIEF-135 — the board's footer copy was taken over while BRIEF-131 O-2 (Field, 2026-12-13) had already put charges in revenue but out of items |

## 1. Summary
The footer reads "รวมทุกเมนู = รายได้และต้นทุนขายในหน้า P&L ช่วงเดียวกัน". With any charge item sold (e.g. ค่าเปิดขวด ฿300), items revenue is lower than P&L revenue by exactly the charges: ฿460 vs ฿760 in the QA run, ฿120 vs ฿420 in the clean repro. Cost sold still matches. The screen copies the board text exactly; the rule (O-2) makes it untrue.

## 2. Steps to reproduce
1. Fresh DB: `migration:run`, `seed:venue`, `seed:menu`.
2. Owner: open a visit, order ช้างดราฟต์ ปกติ ×1 and ค่าเปิดขวด ×1.
3. `GET /api/pnl?period=month&date=<1st of this month>` → `revenue "420.00"`; `GET /api/pnl/items?…` → one row `revenue "120.00"`; open `/pos/reports/pnl/items` — the footer still claims equality.

## 3. Evidence
QA-BRIEF-138 F-2 / X-01: `REPRO-items-1280.png`, `REPRO-pnl-1280.png`, `C05-items-1280.png`, `calls.log` ("REPRO on bar_qa_138_repro").

## 4. Root cause
`app/frontend/src/app/pos/reports/pnl/items/_components/ItemsReport.tsx:25` prints the CD-22 items hint verbatim; `pnl.sql.ts` `ITEM_SALES_SQL` leaves out `item_type = 'charge'` (BRIEF-131 O-2), while revenue keeps them.

## 5. Fix options
- **A (recommended):** reword the footer: "รวมทุกเมนู = รายได้ (ไม่รวมค่าบริการ เช่น ค่าเปิดขวด) และต้นทุนขายในหน้า P&L ช่วงเดียวกัน"; ui.md *Design gaps* row.
- **B:** list charge items on the items page in their own group (revenue only, no cost / margin), so the footer stays true — changes BRIEF-131 O-2 for items.
