# DEFECT-021 — Bar stock row says "(ปิดขายอัตโนมัติอยู่)" while a claim keeps the menus on sale; minus sign is ASCII

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-126 |
| **Surface** | web `/pos/stock` bar layout · **Severity** Low |
| **Found** | 2026-12-12 · kj (Claude Code) · manual test (BRIEF-118 QA, finding F-3) |
| **Should have been caught at** | Dry Run of BRIEF-114 (BR-3: states touched by the change) — DR-056 / G2 changed what "out" means for sale, but the bar row's status copy from BRIEF-102 was not in the brief's read list |

## 1. Summary
Expected:
- While an uncleared claim keeps the menus orderable (L3), the bar row does not say that automatic 86 is in force.
- Negative amounts use U+2212 "−", as history does (BRIEF-108 P-9).

Actual:
- The row reads "-20 ml หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)" while the staff menu returns the item `availableNow: true`.
- The amount uses an ASCII "-".

## 2. Steps to reproduce
Steps 1–5 of DEFECT-020.

## 3. Evidence
- QA report F-3.
- Shots: `REPRO-F2-staff-1280.png`, `C14-history-all.png` (history uses "−").

## 4. Root cause
- `app/frontend/src/app/pos/stock/_lib/open-copy.ts:84` appends " (ปิดขายอัตโนมัติอยู่)" whenever `auto86Enabled` and status is `out`, without knowing about claims; the list has no claim field.
- The bar row amount goes through `formatStock` (`lib/stock/quantity.ts:21`), which writes ASCII "-". BRIEF-108 kept it on purpose for the list, and used the U+2212 formatter only for signed values.

## 5. Fix options
- **A (chosen by Field, in session, 2026-12-12: "pick A") — rides with DEFECT-020 A:** drop the "(ปิดขายอัตโนมัติอยู่)" suffix. The tile on order entry already shows the real sale state, and the row cannot know about claims without a new field. Format negative on-hand with the U+2212 formatter (`lib/stock/signed.ts`).
- **B (with DEFECT-020 B):** with a `claimOpen` field, show "หมด — มีคนกด ยังมีของ" instead.
