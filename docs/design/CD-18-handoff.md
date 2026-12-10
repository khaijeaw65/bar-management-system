---
id: CD-18
title: Back office — suppliers · PO · receive · ซื้อหน้าร้าน · reorder → PO · copy / share
revision: 2
status: approved   # rev 2 approved by Field 2026-12-09; snapshot taken
approved_by: Field
approved_on: 2026-12-09
canvas: https://claude.ai/artifact/TFr5arFaRwatUC4rPnkgSB
canvas_version: 1796831668-3246   # rev 2 as snapshotted (rev 1 = 1794745744-b8f6)
ds_version: 1791561405-c72e
source: docs/features/purchasing/design-source/CD-18/
surfaces: [web-backoffice]
sizes: [1280x800, 1024x768, 390x844]
brief: CD-18-purchasing.md
drs: [DR-031]
depends_on: [CD-16, CD-17]
supersedes: brief paste text where they conflict
---

# CD-18 — จัดซื้อ: ต้องสั่ง · ใบสั่งซื้อ · รับของ · ซื้อหน้าร้าน · ผู้ขาย

Built on The Loft Bar Design System (real DS components; dark/light Theme tweak). **Do not port canvas markup** — HeroUI v3 + tokens. Sample data only (supplier names invented). Template `cd-template.md` v2. The behaviour contract is `docs/features/purchasing/design.md` (P1–P3 rev 2); the screen/state/action tables briefs cite are in `docs/features/purchasing/ui.md`. This file is the canvas record.

## 0. Review items
R1–R7 were answered by Field on 2026-12-09 (requirements.md). Stickies on the canvas are green.

| # | Item | Answer (2026-12-09) |
|---|---|---|
| R1 | Pain point: order by LINE chat with the sales rep · pay on delivery or credit · cash buys with receipts in a drawer → real cost not recorded, unpaid bills remembered by hand | Confirmed |
| R2 | Suggested qty = refill to threshold × 2, rounded up to the purchase unit; editable; ML (CD-26) replaces it later. **Reorder list = items at or below the warning level + staff restock requests** | Accepted |
| R3 | Copy / share marks the PO "ส่งแล้ว" at once, with undo; LINE OA (set up later) = direct send + supplier "รับทราบ" | Accepted |
| R4 | Receipts not editable after save. Mistake → **cancel receipt** (reverses stock + average cost), **allowed only while no later receipt holds the same item (D2)**; otherwise a stock adjustment. Paid status stays editable | Accepted, with the D2 limit |
| R5 | Cash buy lines = stock item or "ค่าใช้จ่าย (ไม่นับสต็อก)" → CD-22 categories. **Payment = โอน / PromptPay · เงินสด; no link to the cash drawer or shift (D4)** | Accepted, drawer dropped |
| R6 | Prices include VAT, no VAT handling | Accepted |
| R7 | New permission `purchasing:manage` (owner / manager group); suppliers archived, not deleted | Accepted |

## 1. Overview
- **Goal:** stock enters with its real cost every time — from a PO sent to the sales rep or a cash buy — and the owner sees who is owed what.
- **User + context:** Beam (manager, `purchasing:manage`) · afternoon before opening on a laptop (reorder → PO) · delivery day at the back door on a phone (receive) · back from Makro (cash buy).
- **Entry → exit:** rail สต็อก › จัดซื้อ › ต้องสั่ง · ใบสั่งซื้อ · รับของ / ใบเสร็จ · ผู้ขาย. Exit: stock + average cost (CD-16) · stock-driven 86 lifts when back above 0 · unpaid → owner dashboard / P&L (CD-22).
- **Out of scope (D9):** LINE OA send (later) · expense categories + P&L (CD-22) · ML reorder (CD-26) · staff-app low-stock tap (CD-28) · shift-close checklist (CD-19 — creates the restock requests the reorder list reads) · backorders (R3).
- **Journeys:** J1 reorder → 2 POs → send PO-0012 (copy) → receive with shortfall + price change + unpaid 30 days (E1–E4) · J2 Makro cash buy: 2 stock lines + ice as expense, paid in cash (E1–E2).

## 2. Boards
| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain (confirmed), user, outcome, entry/exit, journeys, out of scope, decisions |
| `journey-1` | JOURNEY | reorder → PO draft → send sheet → receive shortfall → receipts + Toast |
| `journey-2` | JOURNEY | receipts → cash buy filled → receipts + Toast |
| `reorder · 1280` | STATES | 1 loaded (3 groups) · 2 loading · 3 empty · 4 error · 5 created (Toast) |
| `po` | STATES | 1 list · 2 sent + undo Toast · 3 draft editor · 4 validation · 5 LINE OA send (later) |
| `receive` | STATES | 1 default · 2 shortfall + price change + photo · 3 validation (+ เกินที่สั่ง warning) · 4 saving · 5 1024 |
| `cash-buy` | STATES | 1 empty · 2 filled · 3 photo error · **4 กรอกไม่ครบ** (was: drawer without open shift) — ร้าน = supplier picker + "+ เพิ่มร้านใหม่" |
| `receipts` | STATES | 1 all · 2 unpaid filter · 3 mark paid dialog · 4 empty · **5 cancel receipt** · **6 cancel blocked** |
| `suppliers` | STATES | 1 list · 2 editor drawer (credit days) · 3 no permission |
| `phone · 390` | STATES | reorder · send sheet · receive · cash buy |
| `flow` | FLOW MAP | PO lane · cash buy lane · paying suppliers lane (+ cancel receipt) |
| `Screen` | shared | screen component every board mounts (`renderVals()` = sample data) |

## 3. State coverage
See `docs/features/purchasing/ui.md` → *Screen × State matrix* (the live copy). Not drawn (Field decided 2026-12-09, ui.md PG1–PG4): `PO_NOT_OPEN` → Toast + refresh · `SUPPLIER_NAME_TAKEN` → reuse CD-16 editor·7 · cancel-receipt success Toast + ยกเลิก badge on the row. The `over_ordered` badge **is drawn** (receive·3).

## 4. Action table
Live copy: `docs/features/purchasing/ui.md` → *Action table* (aligned to design.md P2 in the 2026-12-09 pass). Rev 1's routes (`/purchasing/purchase-orders/...`, `/void`, `/payments`, `NO_OPEN_SHIFT`, client-built message) are **superseded** — do not use them.

## 5. e2e script
- **J1:** E1 create from reorder → PO-0012 (3 lines, ฿23,280.00) + PO-0013 (฿7,200.00); หมูยอ (unchecked) stays · E2/E3 copy → PO-0012 status ส่งแล้ว · E4 receive: Jim Beam 1 @ ฿8,640, Bulleit 0, Jameson 1 → total ฿18,000.00, unpaid due 18 ธ.ค.; Jim Beam average cost ฿710.00 → ฿719.13; PO-0012 closed with shortfall 1 ลัง. Bulleit's ยังมีของ claim stays รอตรวจ.
- **J2:** cash buy ฿720.00: หมูยอ +3 แพ็ค, น้ำเชื่อม +2 ขวด, น้ำแข็ง ฿120.00 as expense; จ่ายแล้ว · เงินสด; no cash-drawer entry.
- **J3 (new):** cancel receipt PO-0012 → Jim Beam −12 ขวด, average cost back to ฿710.00; cancel PO-0010 → `RECEIPT_CANCEL_BLOCKED` (PO-0012 later holds the same items).

## 6. Strings & sample data
All in `Screen.dc.html` `renderVals()` (groups, PL, PE, MSG send text, RCV / CASH, RP0, SP, TOASTS). New in rev 2: วิธีจ่าย (โอน / PromptPay · เงินสด) · cancel-receipt dialogs · "เครดิต (วัน)" · "ยังบันทึกไม่ได้ — แก้ 1 จุด".

## 7. Layout & tokens
CD-16 shell, Tabs → จัดซื้อ + SegmentedControl sub-nav. Receive / cash buy = lines table 1.7fr + payment card 1fr; phone single column. Send sheet = dialog 560 (desk) / bottom sheet (phone). Cancel dialogs = 480. Receipts action column 170 (mark paid + cancel icon). Tokens only.

## 8. Components → platform
Tabs · SegmentedControl · Checkbox · Tag(count) · StatTile · Badge(dot) · Input(prefix/suffix) · Select · Radio(description) · Alert · Toast(action) · DataTable(loading) → HeroUI v3 equivalents (StatTile = DS custom). Drawer, dialogs and photo drop zone drawn from tokens (DS gap, CD-12 R8); danger action = `Button variant="danger"`. **Toast without an action must pass `action` null** (CD-17 rev 2 bug).

## 9. Behaviour rules
- PO lines are in purchase units; stock moves in base units: `qty_base = qty_purchase × units_per_purchase × container_size` (X3). Average cost per base unit, shown per container (X4).
- Shortfall closes the PO with a note — no backorder. Over-receive allowed, flagged `over_ordered` — warning Badge "เกินที่สั่ง" (receive·3), not an error.
- Receive lifts a **stock-driven** 86 for items back above 0. It **never** resolves a "ยังมีของ" claim or a manual 86 (X1, stock L2/L4) — the claim is checked at the next เปิดของใหม่ / count.
- Payment = method (โอน / PromptPay · เงินสด) + status. Due date default = receive date + supplier `credit_days`; `credit_days = 0` and cash buys start at จ่ายแล้ว. No cash-drawer / shift link (D4).
- Receipt immutable except `paid` / `paid_at`. Cancel receipt (D2) only while no later non-cancelled receipt holds the same item; otherwise stock adjustment (CD-17).
- Cash-buy expense lines → no stock change, cost to CD-22 category (D3). The ร้าน field is a supplier picker (+ เพิ่มร้านใหม่ → new supplier, `credit_days` 0); no free-text shop column (PS1).
- Mark paid = `{ paidAt? }`, method stays as saved (PS2). After a receipt cancel the PO returns to `sent` if no other active receipt remains, otherwise its status is recomputed (PS3).
- **Standard questions:** filters single-select with counts · supplier search trimmed, substring, case-insensitive · min sizes 1024 / 390 · names truncate in tables, full in inputs · icon-only buttons have `aria-label` · status never colour only.

## 10. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-11-15 | Canvas built (12 boards + shared Screen) · parked as **question** (R1–R7 open) | locked P1–P8; Field 15 Nov |
| 2 | 2026-12-09 | (Field approved the same day, with cash-buy ร้าน = supplier picker and the เกินที่สั่ง badge added) Drawer / personal-money payment and "no open shift" removed → method + status · receive no longer resolves claims · reorder sources = threshold + staff requests · cancel-receipt confirm + blocked boards (receipts·5–6) · supplier `credit_days` · mark-paid = date only · permission `purchasing:manage` · CD-19 / CD-21 references removed · R1–R7 green | design.md P1–P3 rev 2; requirements.md Confirmed; Field 2026-12-09 |

## 11. Source snapshot
Taken 2026-12-09 at canvas version `1796831668-3246`: `docs/features/purchasing/design-source/CD-18/` (28 files). SHA-256 inventory + drift note in `docs/features/purchasing/ui.md`.
