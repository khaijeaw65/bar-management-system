# Purchasing — UI

> Screens, states and actions for `docs/features/purchasing/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md). Every row here is an AC source for the frontend brief.
> Built from the Claude Design handoff `docs/design/CD-18-handoff.md` (rev 1 was written before workflow Rev 24 — the CD came before `design.md`). The handoff stays the record of the canvas; this file is what briefs cite. **Stage 3 pass 2026-12-09:** CD-18 revised to rev 2 against the confirmed requirements + design, action table aligned to design.md P2.

| | |
|---|---|
| **Design** | CD-18 **rev 2 — approved** · canvas https://claude.ai/artifact/TFr5arFaRwatUC4rPnkgSB · version `1796831668-3246` (rev 1 was `1794745744-b8f6`, status `question`) |
| **Design system** | DS version `1791561405-c72e` (The Loft Bar Design System) · `docs/design-system.md` · web = HeroUI v3 |
| **Approved by** | Field, 2026-12-09 (opened the canvas, answered PS1–PS3 and PG1–PG4 in session) |
| **Snapshot** | `design-source/CD-18/` — 28 files, SHA-256 below, taken at version `1796831668-3246` |
| **Frontend brief(s)** | none yet — sliced at stage 4 of `/new-feature` |
| **UI owner** | kj |
| **Open for Field** | nothing in the UI stage. PS1–PS3 are decided below; Cowork (spec session) writes them into `design.md` — this file does not edit it |

## Rev 2 — what changed from rev 1

| # | Change | Source |
|---|---|---|
| 1 | **No cash drawer.** "จ่ายจากลิ้นชัก", "เงินส่วนตัว", the "no open shift" state and every CD-19 pay-out reference are gone. Payment = **method** (โอน / PromptPay · เงินสด) + **status** (ยังไม่จ่าย · จ่ายแล้ว). Cash buy defaults to จ่ายแล้ว · เงินสด. `cash-buy·4` is now "กรอกไม่ครบ" | design D4 · requirements R4 · Field, in session, 2026-12-09 |
| 2 | **Receive never touches "ยังมีของ" claims.** The receive effect line says the claim stays รอตรวจ until the next เปิดของใหม่ / count | design X1 · stock L2 |
| 3 | **Reorder list = items at or below the warning level + staff restock requests.** The "ระบบ + ยังมีของ" source is gone; "เช็กลิสต์ปิดกะ" is shown as a `พนักงานแจ้ง` request | design P2 `GET /purchasing/reorder` · stock `restock_request` |
| 4 | **Cancel receipt is blocked when a later receipt holds the item.** New boards `receipts·5` (confirm) and `receipts·6` (`RECEIPT_CANCEL_BLOCKED` → use a stock adjustment, or cancel the later receipt first). Cancel icon on every receipt row | design D2 |
| 5 | **Supplier `credit_days`** is one numeric field (0 = จ่ายตอนส่ง; due = receive date + days) instead of a เงินสด / เครดิต radio plus days | design P1 `supplier.credit_days` |
| 6 | **Mark paid** = date only; the method is shown read-only (a receipt is immutable except `paid` / `paid_at`) | design *Rules* |
| 7 | Permission wording `purchasing:manage`; "CD-21 = LINE OA settings" references removed (CD-21 is now POS reservations); R1–R7 stickies green with Field's 2026-12-09 answers; pain point no longer marked สมมติฐาน | requirements Q1 |
| 8 | **Cash-buy ร้าน = supplier picker** (existing suppliers + "+ เพิ่มร้านใหม่", `credit_days` 0) instead of free text — no new column (PS1) | Field, in session, 2026-12-09 |
| 9 | **เกินที่สั่ง badge** on a receive line (receive·3), PG2 | Field, in session, 2026-12-09 |

## Overview

- **Goal:** stock enters with its real cost every time — from a PO sent to the sales rep or a cash buy — and the owner sees who is owed what.
- **User + context:** Beam (manager, `purchasing:manage`) · afternoon before opening on a laptop (reorder → PO) · delivery day at the back door on a phone (receive) · back from Makro (cash buy).
- **Entry → exit:** rail สต็อก › จัดซื้อ › ต้องสั่ง · ใบสั่งซื้อ · รับของ / ใบเสร็จ · ผู้ขาย. Exit: stock + average cost (CD-16) · stock-driven 86 lifts when stock is back above 0 · unpaid → owner dashboard / P&L (CD-22).
- **Out of scope (D9):** LINE OA send (later, venue opt-in) · expense categories + P&L (CD-22) · ML reorder (CD-26) · staff-app low-stock tap (CD-28) · shift-close checklist (CD-19 — it creates the restock requests this list reads) · backorders (R3).
- **Journeys:** J1 reorder → 2 POs → send PO-0012 (copy) → receive with shortfall + price change + unpaid 30 days (E1–E4) · J2 Makro cash buy: 2 stock lines + ice as expense, paid in cash (E1–E2).

## Screens (boards)

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, pain (confirmed), user, outcome, entry/exit, journeys, out of scope, decisions |
| `journey-1` | JOURNEY | reorder → PO draft → send sheet → receive shortfall → receipts + Toast |
| `journey-2` | JOURNEY | receipts → cash buy filled → receipts + Toast |
| `reorder · 1280` | STATES | 1 loaded (3 groups, incl. ยังไม่มีผู้ขายประจำ) · 2 loading · 3 empty · 4 error · 5 created (Toast) |
| `po` | STATES | 1 list (new drafts highlighted) · 2 sent + undo Toast · 3 draft editor · 4 validation · 5 LINE OA send (later) |
| `receive` | STATES | 1 default (received = ordered) · 2 shortfall + price change + photo · 3 validation · 4 saving · 5 1024 |
| `cash-buy` | STATES | 1 empty · 2 filled · 3 photo error · **4 กรอกไม่ครบ** |
| `receipts` | STATES | 1 all · 2 unpaid filter · 3 mark paid dialog · 4 empty · **5 cancel receipt (confirm)** · **6 cancel blocked** |
| `suppliers` | STATES | 1 list · 2 editor drawer (credit days) · 3 no permission |
| `phone · 390` | STATES | reorder · send sheet (bottom sheet) · receive · cash buy |
| `flow` | FLOW MAP | PO lane · cash buy lane · paying suppliers lane (+ cancel receipt) |
| `Screen` | shared | screen component every board mounts (`renderVals()` = sample data) |

## Screen × State matrix

| State | Reorder | PO list | PO editor | Send | Receive | Cash buy | Receipts | Suppliers |
|---|---|---|---|---|---|---|---|---|
| default | ✓ ·1 | ✓ po·1 | ✓ po·3 | ✓ J1·3 | ✓ ·1 | ✓ ·2 | ✓ ·1 | ✓ ·1 |
| loading | ✓ ·2 | shared reorder·2 | shared | n/a | shared | n/a | shared | shared |
| empty | ✓ ·3 | **not drawn** (same pattern as receipts·4) | n/a | n/a | n/a | ✓ ·1 | ✓ ·4 | **not drawn** |
| error + retry | ✓ ·4 | shared | shared | copy failed → **not drawn** (fallback: select text) | network → Toast error (CD-16 pattern) | same | shared | shared |
| validation | n/a | n/a | ✓ po·4 | n/a | ✓ ·3 | ✓ ·4 | n/a (dialog has a default date) | n/a (drawer, required name) |
| pending | ✓ (creating label) | n/a | n/a | n/a | ✓ ·4 | shared receive·4 | n/a | n/a |
| success feedback | ✓ ·5 | ✓ po·2 | n/a | ✓ po·2 | ✓ J1·5 | ✓ J2·3 | ✓ | n/a |
| failure per reason | n/a | n/a | n/a | `PO_NOT_OPEN` **not drawn** (PG1) | `PO_NOT_OPEN` **not drawn** (PG1) | n/a | ✓ ·6 `RECEIPT_CANCEL_BLOCKED` (confirm ·5) · cancelled row **not drawn** (PG4) | `SUPPLIER_NAME_TAKEN` **not drawn** (PG3) |
| permission denied | shared suppliers·3 | shared | shared | shared | shared | shared | shared | ✓ ·3 |
| smallest size | 390 ✓ | — | — | 390 ✓ | 1024 ✓ · 390 ✓ | 390 ✓ | — | — |

## Action table

API status: **planned** — contract approved in `design.md` P1–P3 rev 2 (Field, 2026-12-09); no purchasing module exists yet, so nothing is available. Permission for every row: `purchasing:manage` (P3). Mapping of an error code to a board is proposed here where `design.md` only lists the code.

| Action | API (status) | Success → UI | Failure reason → UI | Idempotency |
|---|---|---|---|---|
| reorder list | `GET /purchasing/reorder` (planned P2) → items with `quantity_on_hand ≤ low_stock_threshold` ∪ open `restock_request`, each with `suggestedQty` (refill to threshold × 2, rounded up to the purchase unit, min 1) | reorder·1 | network → ·4 | n/a |
| create POs from reorder | `POST /purchasing/reorder/po` `{ lines }` (planned P2) → one draft PO per default supplier; items without one return in `unassigned` | reorder·5 Toast; `unassigned` stays as the unchecked ยังไม่มีผู้ขายประจำ group | network → Toast error | client key per tap (brief) |
| PO list / create / edit | `GET/POST/PATCH /purchasing/orders` (planned P2) | po·1 / po·3 | `400 VALIDATION_ERROR` → po·4 | n/a |
| cancel PO | `POST /purchasing/orders/:id/cancel` (planned P2) — replaces rev 1's "delete draft" | po·1 without the row, Toast | `PO_NOT_OPEN 409` → Toast error + refresh (**not drawn**, PG1) | n/a |
| send (copy / share) | `POST /purchasing/orders/:id/send` → `{ message }` and marks `sent` (planned P2). The Thai message is built **on the server** (`po-message.ts`), not in the browser as rev 1 assumed | po·2 Toast with undo | `PO_NOT_OPEN 409` → as above · copy / share blocked by the browser → select-text fallback (**not drawn**) | idempotent per PO |
| unsend (Toast undo) | `POST /purchasing/orders/:id/unsend` (planned P2) | PO back to ร่าง | network → Toast error | n/a |
| send via LINE OA | **not in P2** — later, venue opt-in | — | — | — |
| receive a PO | `POST /purchasing/receipts` `{ clientKey, source: 'po', poId, lines, paymentMethod, paid, dueDate?, photoKey? }` (planned P2). A **draft** PO may be received (it is marked sent). All lines in full → `received`, otherwise `closed_short`. Over-receive allowed, line flagged `over_ordered` | J1·5 | `400 VALIDATION_ERROR` → receive·3 · `PO_NOT_OPEN 409` (already received / closed / cancelled) → Toast error + back to the PO list (**not drawn**, PG1) · network → Toast error, stay | `clientKey` per form; a retry returns the first receipt |
| cash buy ("ซื้อหน้าร้าน") | same endpoint with `source: 'cash_buy'`, `supplierId?` (the ร้าน picker); each line = stock item or expense (`description`, `lineTotal`) (planned P2). **No `NO_OPEN_SHIFT`** — dropped with the drawer link (D4). "+ เพิ่มร้านใหม่" creates a supplier first (`POST /purchasing/suppliers`, `credit_days` 0) — brief picks inline mini-form or the supplier drawer prefilled | J2·3 | `400` → cash·4 · photo upload failure → cash·3 (save without photo) · network → Toast error | `clientKey` per form |
| photo upload | presigned POST through `StorageService` (DR-020) — endpoint name not in P2, brief names it | thumbnail | cash·3 | n/a |
| receipts list | `GET /purchasing/receipts?paid&from&to` (planned P2) — ทั้งหมด / ค้างจ่าย use `paid`; **เลยกำหนด is computed in the browser** (unpaid + `due_date` before today) | receipts·1 / ·2 | network → shared error | n/a |
| mark paid | `POST /purchasing/receipts/:id/mark-paid` body `{ paidAt? }` (default now) (planned P2; body decided PS2) — the method stays as saved, shown read-only | row → จ่ายแล้ว | retry | idempotent |
| cancel receipt | `POST /purchasing/receipts/:id/cancel` (planned P2) — confirm receipts·5; reverses stock + average cost (stock port `reverseReceive`). The PO returns to `sent` when it has no other active receipt, otherwise its status is recomputed (`received` / `closed_short`) (PS3) | row marked ยกเลิก + Toast (PG4) | `409 RECEIPT_CANCEL_BLOCKED` → receipts·6 | idempotent per receipt |
| suppliers | `GET/POST/PATCH /purchasing/suppliers` · `POST /purchasing/suppliers/:id/archive` (planned P2) — fields incl. `credit_days` | suppliers·1 / ·2 | `SUPPLIER_NAME_TAKEN 409` → inline name error (**not drawn**, PG3) · `400` → required name | n/a |

## Messages & strings

All in `Screen.dc.html` `renderVals()` (groups, PL, PE, MSG send text, RCV / CASH, RP0, SP, TOASTS). Thai PO message template = `MSG` (greeting, venue, PO no + date, lines "ชื่อ — n หน่วยซื้อ (= n ขวด)", requested date, note, sign-off). Strings new in rev 2: "วิธีจ่าย · โอน / PromptPay · เงินสด" · "ยังไม่จ่าย / จ่ายแล้ว" · "ยกเลิกใบรับ PO-0012?" · "ยกเลิกใบรับ PO-0010 ไม่ได้ — มีใบรับที่ใหม่กว่ารับของรายการเดียวกัน" · "เครดิต (วัน) — 0 = จ่ายตอนส่ง" · "ยังบันทึกไม่ได้ — แก้ 1 จุด".

## Behaviour decisions

- Order / receive in purchase units, stock in base units: `qty_base = qty_purchase × units_per_purchase` (base units per purchase unit, as stored; no purchase unit → `× container_size, or 1`; shown in containers as `units_per_purchase ÷ container_size`) (design X3). Average cost per base unit, shown per container; `new = (q_old × avg_old + q_in × c_in) / (q_old + q_in)` when `q_old > 0`, else the incoming cost (X4).
- Shortfall closes the PO with a note — no backorder (R3). Over-receive is allowed and flagged `over_ordered` (drawn in receive·3, PG2).
- Receive lifts a stock-driven 86 for items back above 0 and **never** touches a manual 86 or a "ยังมีของ" claim (stock L2 / L4, purchasing X1).
- Payment: every receipt has a method (โอน / PromptPay · เงินสด) and paid / unpaid. Due date default = receive date + supplier `credit_days`; a supplier with 0 days starts at จ่ายแล้ว; cash buy starts at จ่ายแล้ว · เงินสด. No link to the cash drawer or shift (D4).
- A receipt is immutable once saved except `paid` / `paid_at`. A mistake = cancel receipt (D2), allowed only while no later non-cancelled receipt holds the same item; otherwise a stock adjustment (CD-17).
- Cash-buy lines that are a category C item or have no item are expenses: no stock change, cost goes to P&L (D3).
- Prices include VAT, no VAT handling (R6).
- **Standard questions:** filters single-select with counts (counts do not change while searching) · supplier search trimmed, substring, case-insensitive; Escape clears the query only · min sizes 1024 / 390 · names truncate in tables, full in inputs · icon-only buttons have `aria-label` (cancel receipt = "ยกเลิกใบรับ <เลขที่>") · status never colour only · every value from the API except fixed copy.

## Spec decisions (Field, 2026-12-09)

No spec file was edited here. Cowork (spec session) writes PS1–PS3 into `design.md`; until then this table is the source.

| # | Decision | Effect on UI |
|---|---|---|
| PS1 | **No new column.** The cash-buy "ร้าน" field is a supplier picker with "+ เพิ่มร้านใหม่" (`supplier_id`, `credit_days` 0) | cash-buy redrawn (rev 2 row 8); receipts list "ผู้ขาย / ร้าน" shows the supplier name |
| PS2 | `mark-paid` body `{ paidAt? }` (default now); the method stays as saved | mark-paid dialog = date only, method read-only (rev 2 row 6) |
| PS3 | After a receipt cancel the PO returns to `sent` when it has no other active receipt; otherwise its status is recomputed (`received` / `closed_short`) | PO list reflects the new status after a cancel |

## Design gaps (Field, 2026-12-09: all as recommended — nothing redrawn)

| # | Gap | Decision |
|---|---|---|
| PG1 | `PO_NOT_OPEN 409` on receive / send / cancel | Toast error "ใบสั่งซื้อนี้ปิดแล้ว" + refresh the PO list |
| PG2 | `over_ordered` flag on a receive line | **drawn** (Field: as recommended) — warning Badge "เกินที่สั่ง 1 ลัง" on Jim Beam in receive·3; a warning, not an error (over-receive is allowed) |
| PG3 | `SUPPLIER_NAME_TAKEN` inline error in the supplier drawer | reuse CD-16 editor·7 |
| PG4 | Cancel receipt success + cancelled row | Toast + ยกเลิก badge, row stays visible |
| PG5 | Default-supplier picker on reorder's ยังไม่มีผู้ขายประจำ group (design Q1, Field, in session, 2026-12-11) | **not drawn** — reuse the cash-buy supplier picker per row; choosing a supplier moves the item into that supplier's group (checked) |

## Design input (what goes into Claude Design)

Already drawn — the CD brief `docs/design/CD-18-purchasing.md` holds the pasted input. A new version starts from requirements → *Flow* and this file, never the DB schema.

## Design source snapshot

Taken 2026-12-09 from the approved canvas (artifact `d4a04393-3915-4020-ae82-bdcdba42a138`, version `1796831668-3246`, DS `1791561405-c72e`, Claude Design, cd-template §6). Boards were read as text and never opened as HTML. The 12 `.dc.html` boards + `canvas.json` are byte copies of the artifact files (SHA-256 equal to the artifact's `list_files`). The DS bundle, fonts, tokens and the Lucide UMD are byte-identical to the CD-14 / CD-16 / CD-17 snapshots, so they were copied on disk from `docs/features/stock/design-source/CD-16/` (the Lucide asset `/_blob/1e78c1ba…` has the same SHA-256 as the CD-16 blob; the artifact's asset list confirms it).

| File | Bytes | SHA-256 |
|---|---|---|
| `blobs/1e78c1baad4ca80bc58e3d10a8ec7c71.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` |
| `project/CashBuy.dc.html` | 4524 | `2d89c84c5075497b4fc4e88c11b559cebc826e728f05bdc6363a184dffe242d3` |
| `project/Flow.dc.html` | 5513 | `75baf4d5ad3bf5be338d0a47f4add16680a4f9eabfdebf2957fa6e8d2b4b66a4` |
| `project/Journey1.dc.html` | 9951 | `df4cad3fec242b058866b4b0c4fa9831c4dc4d195217175051c9826db18e379d` |
| `project/Journey2.dc.html` | 5593 | `a3bd39698343869eb1df05b30091f2b1b03a7233499622189cbfa746edd9fa1d` |
| `project/Main.dc.html` | 5226 | `37e7b0de725c768acce3fb6b667e9c300326f1d14e9fe3a2198d42c5c7b19551` |
| `project/Overview.dc.html` | 11122 | `e7e6fff19814a25830a27f852ff54e73b4bac9ebf553e135b5fc8b5215e8b59f` |
| `project/Phone.dc.html` | 3850 | `59c698be7d8335661db128a2b8f43f925ee6eea1e2f915eacfbd678464e04195` |
| `project/Po.dc.html` | 5111 | `75174f437c5fd56f74ffc256f0e4f1c2521e34d8f46dbe12ee440e5927847563` |
| `project/Receipts.dc.html` | 5782 | `950db79fe3e8f9c4411b24ad5cdb9f23440db138d3df43b32ed8c1f9592065ce` |
| `project/Receive.dc.html` | 5274 | `52c5f8d046e56436ae865800bf3493a2dac740647859b1ebb5650fa95215d4f8` |
| `project/Screen.dc.html` | 75437 | `821a71d8034a910da9a46551cb5eb83eb64fb4df493e93e5f6f3a65dfb1a2771` |
| `project/Suppliers.dc.html` | 3866 | `7b7c062971c11d0ac0b74a1c508e9279b1460dd3a048d5d9fa8ff56b53e0c744` |
| `project/canvas.json` | 8033 | `5852fae58bc6cbedb386cc849740cb675e4193cc9df72ca071995148e27d8455` |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` |

**Dependency closure.** Boards reference only `./support.js` (editor runtime, not a file) · `ds/theloftbardesignsystem_99bbff/styles.css` (+ `tokens/*.css`, fonts) · the Lucide UMD blob · each other (`Screen` is imported by every board). All present above. Photos in the canvas are drawn placeholders — no image files.

**Repo drift.** Same DS bytes as the stock snapshot, so the 2026-12-09 `app/frontend/src/app/globals.css` comparison in `docs/features/stock/ui.md` (D1, D2) applies unchanged. No new token was introduced in rev 2.
