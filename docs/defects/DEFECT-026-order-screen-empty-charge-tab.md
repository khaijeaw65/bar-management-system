# DEFECT-026 — The staff order screen shows a "ค่าบริการ" tab that can never list anything

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web POS — โต๊ะ › สั่งแทนลูกค้า (`/pos/tables/<visit>/order`) · **Severity** Low (S3 — UI) |
| **Found** | 2026-12-13 · BRIEF-139 QA pass (Claude Code) · finding F-1 · logged at audit (Cowork) |
| **Should have been caught at** | e2e / CD review — the order screen's mocks have no category made only of `charge` items, so no test or board state shows a tab with nothing to add |

## 1. Summary
Staff order screen tabs: ทั้งหมด · โปรโมชั่น · เบียร์สด · ค็อกเทล · ไฮบอล · อาหาร · **ค่าบริการ**. The screen hides `charge` items on purpose, and ค่าบริการ holds only a charge item (ค่าเปิดขวด), so pressing the tab shows the search empty state "ไม่พบเมนูที่ค้นหา · ลองค้นหาด้วยคำอื่น หรือล้างตัวกรอง" with nothing typed. Expected: no tab for a category with nothing to add (the guest menu already leaves it out).

## 2. Steps to reproduce
1. Fresh DB: `migration:run`, `seed:venue`, `seed:menu`; staff demo login.
2. `/pos/tables` → T1 → เปิดโต๊ะ → สั่งแทนลูกค้า.
3. Press the tab ค่าบริการ.

## 3. Evidence
BRIEF-139 run: `.field-kit/proof/qa/shots/REPRO-F1-charge-tab.png` (clean repro DB `bar_qa_139_repro`), `P11-order-charge-tab.png` (run) — tab selected, empty search box, "ไม่พบเมนูที่ค้นหา". Seed: category ค่าบริการ → one item `ค่าเปิดขวด | charge`.

## 4. Root cause
`app/frontend/src/app/pos/tables/[visitId]/order/catalog.ts:20-27` — `visibleItems` drops `itemType === "charge"`; `:29-31` `sortedCategories` returns every category; `_components/MenuPanel.tsx:40` builds the tabs from `sortedCategories(categories)`, so a category whose items are all charges still gets a tab. The empty state copy is the search one (`_components/MenuResults.tsx:45`).

## 5. Fix options
- **A (recommended):** build the tabs only from categories that have at least one non-charge item (filter in `sortedCategories` or a `tabCategories(categories, items)` helper, with a unit test). Small, one file + test; matches the guest menu.
- **B:** keep the tab and show its own empty copy ("ค่าบริการเพิ่มโดยระบบ — สั่งจากหน้านี้ไม่ได้"). Keeps a tab nobody can use.
- **C:** accept.
