# DEFECT-020 — A "ยังมีของ" claim cannot settle at the next open: the bar cannot tap เปิดของใหม่ while stock ≤ 0

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-126 |
| **Surface** | web `/pos/stock` bar layout · **Severity** Medium |
| **Found** | 2026-12-12 · kj (Claude Code) · manual test (BRIEF-118 QA, finding F-2) |
| **Should have been caught at** | DOC-n (spec review) — the G2 design (R5 note "ระบบตรวจตอนเปิดขวดใหม่") and design L2 assume a claimed bottle can be opened, but BRIEF-102 P-4 hides the button at status `out`, and no review compared the two rules |

## 1. Summary
Expected (design L2; CD-17 override decision; G2 R5 — the claim modal tells staff "ระบบตรวจตอนเปิดขวดใหม่"): the bartender opens the bottle they claimed and taps เปิดของใหม่, and that open settles the claim as met or unmet.

Actual:
- A claim exists only while stock ≤ 0, and at status `out` the bar row shows "หมด — รอรับของ" with **no** เปิดของใหม่ button.
- The open path can't be reached until a receive, count or adjust lifts stock above 0, and a count settles the claim first anyway.
- Bottles opened during a claim go unrecorded, so the next open reports "ขายเกิน 1 ขวด / อาจลืมกด เปิดของใหม่".

## 2. Steps to reproduce
1. Gin (A, ml, ขวด 700, opening 700); `PUT /menu/variants/<เนโกรนี ปกติ>/ingredients` Gin 30.
2. Staff `POST /inventory/items/<Gin>/open`.
3. Staff opens a T1 visit and orders 24 × เนโกรนี → Gin −20.
4. Staff `POST /inventory/overrides {"menuItemId":<เนโกรนี>,"claimedQty":"700"}` → 200; the menu is on sale.
5. Staff opens `/pos/stock`: the Gin row has no เปิดของใหม่.

## 3. Evidence
- QA report F-2.
- Shots: `REPRO-F2-staff-1280.png`, `F-rum-row-staff-1280.png`, `C07b-open-soldbeyond-toast.png`.
- The API accepts an open at ≤ 0 (BRIEF-094 has no such guard). The block is UI only.

## 4. Root cause
`app/frontend/src/app/pos/stock/_lib/open-copy.ts:84-85` (`openStateOf`, status `out` → `openable: false`) implements BRIEF-102 P-4 ("status `out` → 'หมด — รอรับของ' …, no button"). That rule predates the claim screens. Design L2 and G2 R5 expect the open to be possible. The stock list has no field saying a claim is open (`StockListItemSchema`), so the UI cannot tell "out, waiting for delivery" from "out on paper, the bar says there is still a bottle".

## 5. Fix options
- **A (chosen by Field, in session, 2026-12-12: "pick A"):** show เปิดของใหม่ at status `out` too (all statuses for A / B items with a container). The API already allows it. Opening while out records the bottle and settles any claim (L2). No contract change: one rule in `open-copy.ts` + its tests, and BRIEF-102 P-4 superseded by a Pre-decided item in the fix brief (the rule is in no spec file — only in that merged brief). Trade-off: a bartender could tap open on an item that really is out, but that would only add a loss row the owner sees.
- **B:** show it only when the item has an uncleared claim. This needs a new list field (`claimOpen`) — a contract change (DR) plus backend. More exact, more work.
- **C:** keep P-4 and change the G2 modal note to "ระบบตรวจตอนนับสต็อก". A claim then settles only at a count, and bottles opened under a claim stay unrecorded.
