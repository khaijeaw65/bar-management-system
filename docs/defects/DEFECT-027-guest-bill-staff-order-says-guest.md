# DEFECT-027 — The guest bill says "สั่งโดย ลูกค้า" on lines the staff entered

| | |
|---|---|
| **Status** | Logged |
| **Fixed by** | none |
| **Surface** | web customer — บิลโต๊ะ (`/customer/tab`) · **Severity** Low (S3 — wrong attribution shown to guests) |
| **Found** | 2026-12-13 · BRIEF-139 QA pass (Claude Code) · observation O-5 · logged at audit (Cowork) on Field's call ("log as defect") |
| **Should have been caught at** | CODE-n / `/review` — an invented `??` fallback (core ban: no invented fallbacks) turns "no name" into a claim that a guest ordered it |

## 1. Summary
A line the staff placed from the POS without a name (`orderedByName: null`) shows on the guest's phone as "สั่งโดย ลูกค้า". Expected: no "สั่งโดย" line (as the POS shows it), or wording that does not credit a guest. Every guest order carries the guest's nickname (`customer-order.service.ts:84`), so `null` means the line came from the POS.

## 2. Steps to reproduce
1. Staff opens a table and orders ค่าเปิดขวด through the API (or any item from สั่งแทนลูกค้า without choosing a name).
2. A guest scans that table's QR (`/scan/<qr_token>`), sets a nickname, opens บิลโต๊ะ.
3. The staff line reads "สั่งโดย ลูกค้า".

## 3. Evidence
BRIEF-139 run, C2 (`P11-guest-ordered.png` area): ค่าเปิดขวด placed by staff shows "สั่งโดย ลูกค้า" on the guest bill, next to the guest's own line "สั่งโดย ดี".

## 4. Root cause
`app/frontend/src/app/customer/tab/_components/TabLineRow.tsx:15` — `สั่งโดย {line.orderedByName ?? "ลูกค้า"}`. The POS hides the line when the name is null (`pos/tables/[visitId]/order/_components/CartLine.tsx:124`, `pos/tables/_components/session-groups.ts:127`); the guest bill invents one.

## 5. Fix options
- **A (recommended):** render the "สั่งโดย" line only when `orderedByName` is set, as the POS does; unit test for a null-name line. One file + test, no contract change.
- **B:** show "สั่งผ่านพนักงาน" when null. Clearer for guests, but a staff order given a guest's name in NameChips would still read as that guest's — same as today.
- **C:** accept.
