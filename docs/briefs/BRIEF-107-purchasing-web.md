# BRIEF-107 — The manager runs purchasing on the POS: suppliers, purchase orders and the send sheet, receive and cash buy, receipts (purchasing slices ⑤ ⑥ ⑦) + MenuEditor CI flake chore

| | |
|---|---|
| **Owner** | Field · **Implementer** agy (Antigravity) · **Auditor** Cowork |
| **Type** | Feature (+ one Chore step, §12) |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) · [design](../features/purchasing/design.md) *Slices* ⑤ ⑥ ⑦ · [ui](../features/purchasing/ui.md) CD-18 `po`, `suppliers`, `receive`, `cash-buy`, `receipts`, `journey-1` 2–5, `journey-2`, `phone · 390` send sheet / receive / cash buy |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-091 (suppliers + PO API, #159), BRIEF-098 (receive + cash buy API, #167), BRIEF-104 (receipts API, #175), BRIEF-106 (`StockTabs`, #176) — merged (`origin/main` `8d60034`; BRIEF-105 also merged, #174) · in flight: none · **Unblocks** ⑧ reorder → PO web (needs ④ too) |
| **Sections on** | `e2e` `runproof` `ui` |
| **UI** | screens (CD-18 rev 2, approved 2026-12-09, snapshot `docs/features/purchasing/design-source/CD-18/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | none hard (web only, on built APIs; contracts and backend unchanged) · **owner-accepted oversize** — three web slices + one chore in one brief (Field, in session, 2026-12-12 05:32: "104 merged go with next one and make it big brief i'm gonna let agent run and rest") |

> **Unattended run.** Field is away while this runs. Reading taken by Cowork: "next one" = the purchasing web slices whose APIs are built (⑤ ⑥ ⑦; ⑧ waits for the ④ backend); "big" = all three in one brief; the MenuEditor flake fix Field sent with the request is §12. Items marked *Cowork proposal (delegated)* were decided by Cowork under that message and are listed for Field to confirm at audit. Executor: a gap the code answers → close it and log it; a gap that needs Field → stop that path only, log it under Blockers, carry on with the other steps (Guard procedure).

## 1. Goal
The manager (`purchasing:manage`) opens สต็อก › จัดซื้อ and does purchasing end to end on the POS. They keep a supplier list with credit days. They draft a purchase order, copy the Thai message to the sales rep's LINE (which marks it sent, with undo), and receive the delivery with real quantities and prices. They record a cash buy from Makro with an optional photo, and see who is owed what: mark paid, or cancel a wrong receipt. Requirements: R1–R7 of `requirements.md` (R8 reorder is ⑧).

## 2. Scope
**In:**
- **Web:** the จัดซื้อ tab on the manager's `/pos/stock` and the routes in P-1 · suppliers list + drawer (`suppliers` ·1–3) · PO list (`po` ·1–2) · PO editor (`po` ·3–4) · send sheet (`journey-1` ·3, `phone · 390`) · receive (`receive` ·1–5) · cash buy (`cash-buy` ·1–4) · receipts list, mark paid, cancel, cancel blocked (`receipts` ·1–6) · receipt photo upload.
- Mocks + Playwright specs for all of the above.
- **Chore (§12):** `MenuEditor.test.tsx` → `userEvent.setup({ delay: null })`.

**Out:** reorder (ต้องสั่ง) sub-tab and default-supplier picker (⑧, needs the ④ backend) · LINE OA send (`po` ·5, later) · receipt stats tiles, supplier "ส่งรายการ" and "ค้างจ่าย" columns, "ครั้งก่อน" last price (no API — P-12) · average-cost projection in the effect lines (P-8) · any backend, contracts or `openapi.json` change · expenses / P&L (CD-22).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner / manager opens `/pos/stock` · clicks จัดซื้อ · opens `/pos/stock/purchasing` · staff opens `/pos/stock/purchasing/orders` | a third tab "จัดซื้อ" (P-1) · `/pos/stock/purchasing/orders` with sub-tabs ใบสั่งซื้อ · รับของ / ใบเสร็จ · ผู้ขาย · redirected to `/pos/stock/purchasing/orders` · the shared denied screen ("ไม่มีสิทธิ์") |
| 2 | Suppliers loads · delayed · none · 500 | rows per P-3 (`suppliers` ·1) · skeleton · "ยังไม่มีผู้ขาย" + เพิ่มผู้ขาย · error + ลองอีกครั้ง |
| 3 | เพิ่มผู้ขาย / a row → drawer: save · name empty · name taken · ปิดใช้งาน | one `POST` / `PATCH /purchasing/suppliers[/:id]` with the P-3 body; drawer closes, Toast, list refetched (`suppliers` ·2) · inline "กรุณากรอกชื่อผู้ขาย", no request · inline "มีผู้ขายชื่อนี้แล้ว" under the name (PG3), drawer kept · confirm → `POST /purchasing/suppliers/:id/archive`, row gone |
| 4 | PO list loads · each filter chip · delayed · none · 500 · more pages | rows in API order per P-4 (`po` ·1) · `GET /purchasing/orders?status=…` per chip, counts from `counts` · skeleton · "ยังไม่มีใบสั่งซื้อ" + สร้างใบสั่งซื้อ · error + retry · "โหลดเพิ่ม" with `cursor` |
| 5 | สร้างใบสั่งซื้อ: pick เจริญผล ลิคเคอร์, add Jameson ×1, Gin ×2 (prices left as prefilled), บันทึกร่าง · no supplier · no line · qty 0 | one `POST /purchasing/orders` (P-5 body) → `/pos/stock/purchasing/orders/<id>`, Toast "บันทึกร่างแล้ว" · inline "เลือกผู้ขาย" · "เพิ่มอย่างน้อย 1 รายการ" · inline "มากกว่า 0" + Alert "จำนวน {name} ต้องมากกว่า 0 (หรือลบบรรทัดนี้)" (`po` ·4); no request for the three |
| 6 | Edit a draft and save · ลบร่าง on a draft · ยกเลิกใบสั่งซื้อ on a sent PO · open a received / closed_short / cancelled PO | one `PATCH /purchasing/orders/:id` · confirm → `POST …/:id/cancel` → PO list + Toast "ยกเลิก {poNo} แล้ว" · same · read-only editor, no actions but back (P-5) |
| 7 | ส่งใบสั่งซื้อ on a saved draft · คัดลอกข้อความ · เลิกทำ · clipboard refused · unsaved edits · `PO_NOT_OPEN` | one `POST …/:id/send` → sheet "ส่ง {poNo} ถึง {supplier}" with the returned `message` · clipboard = `message`, sheet closes, Toast "คัดลอกแล้ว · {poNo} ส่งแล้ว" + เลิกทำ (`po` ·2) · `POST …/:id/unsend`, badge back to ร่าง · message text selected + "คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง" · button disabled with "บันทึกก่อนส่ง" · Toast "ใบสั่งซื้อนี้ปิดแล้ว", PO queries refetched and the URL becomes `/pos/stock/purchasing/orders` (PG1) (P-6) |
| 8 | รับของ on a sent PO (credit 30 วัน): defaults · Jameson got 1 @ 9,480.00, Gin got 0 · save | lines = PO lines, got = ordered, price = expected, flags "ครบ" (`receive` ·1) · price delta "+฿120.00 จากราคาที่สั่ง", Gin "ขาด 2 ลัง" (·2) · one `POST /purchasing/receipts` with a `clientKey`, Gin omitted, `lineTotal` per P-7, `paid false`, `dueDate` today + 30, `paymentMethod "transfer"` → `/pos/stock/purchasing/receipts?new=<id>`, Toast (P-9) (`journey-1` ·5) |
| 9 | Receive: got 2 on a line ordered 1 · price empty · ยังไม่จ่าย without a date · all got 0 · pending · network failure · `PO_NOT_OPEN` | "เกินที่สั่ง 1 ลัง" (PG2, warning, still saves) · inline "ใส่ราคา" · inline "เลือกวันที่" · "ต้องได้รับอย่างน้อย 1 รายการ"; the three errors also give Alert "ยังบันทึกไม่ได้ — แก้ n จุด" and no request (·3) · button "กำลังบันทึก…" locked (·4) · Toast error, form kept, same `clientKey` on resubmit · Toast "ใบสั่งซื้อนี้ปิดแล้ว" → PO list |
| 10 | Photo on receive / cash buy: pick a jpg · upload fails | `POST /purchasing/receipts/image-upload-url` → upload → thumbnail; the receipt body carries `photoKey` · error state "อัปโหลดรูปไม่สำเร็จ · บันทึกได้โดยไม่มีรูป" (`cash-buy` ·3), save sends `photoKey: null` (P-10) |
| 11 | ซื้อหน้าร้าน (receipts header): empty · ร้าน "แม็คโคร สาขาลาดพร้าว", stock line ปีกไก่ 3 ราคารวม 360.00, expense "น้ำแข็ง 2 ถุง" ราคารวม 120.00, save · "+ เพิ่มร้านใหม่" · expense without price · ยังไม่จ่าย | `cash-buy` ·1 · one `POST /purchasing/receipts` `source "cash_buy"`, `supplierId`, item line `{ inventoryItemId: WINGS, description: null, qtyPurchaseUnits: "3", lineTotal: "360.00" }`, expense line `{ inventoryItemId: null, description: "น้ำแข็ง 2 ถุง", qtyPurchaseUnits: null, lineTotal: "120.00" }`, `paid true`, `paymentMethod "cash"`, `dueDate null`, `photoKey null`, `poId null` → receipts + Toast "บันทึกซื้อหน้าร้านแล้ว" (`journey-2`) · the supplier drawer with เครดิต 0; after save the new shop is selected · inline "ใส่ราคา" + Alert (·4) · due date required (P-8) |
| 12 | Receipts loads · each chip · delayed · none · 500 · more pages · `?new=<id>` | rows per P-11 (`receipts` ·1) · ทั้งหมด → no `paid`; ค้างจ่าย → `paid=false`; เลยกำหนด → every `paid=false` page, overdue rows only (P-11); จ่ายแล้ว → `paid=true` (·2) · skeleton · "ยังไม่มีใบรับของ" + ซื้อหน้าร้าน (·4) · error + retry · โหลดเพิ่ม · that row highlighted |
| 13 | จ่ายแล้ว on an unpaid row: today · an earlier date · a future date | dialog (·3) → one `POST /purchasing/receipts/:id/mark-paid` with `{}` · with `paidAt` (P-11) · the picker refuses dates after today; row → จ่ายแล้ว |
| 14 | Cancel icon (aria-label "ยกเลิกใบรับ {label}") → confirm · `RECEIPT_CANCEL_BLOCKED` | `POST /purchasing/receipts/:id/cancel` → row stays (under ทั้งหมด — the `paid` filters leave cancelled rows out) with badge "ยกเลิก", Toast "ยกเลิกใบรับ {label} แล้ว" (·5, PG4) · dialog "ยกเลิกใบรับ {label} ไม่ได้" with the API message + "ไปที่ปรับยอดสต็อก" → `/pos/stock/loss` (·6) |
| 15 | 1024 × 768 · 390 × 844 | PO list, editor, receipts, suppliers fit 1024 with no horizontal scroll and names truncated (`truncate` class, checked on the screenshot) · at 390 the send sheet is a full-width bottom sheet, receive and cash buy are one column with lines as cards (`phone · 390`) (P-13) |
| 16 | Chore §12 | `MenuEditor.test.tsx` uses `userEvent.setup({ delay: null })` in every test; before / after timings and 3 green repeat runs in the handoff |
| 17 | Full frontend suites | green |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/purchasing.ts` (new, + test) | one wrapper per endpoint (P-2), `findPurchaseOrder` |
| `app/frontend/src/lib/permissions/pos-routes.ts` · `pos-routes.test.ts` | the purchasing rule (P-1) |
| `app/frontend/src/app/pos/stock/_components/StockTabs.tsx` (+ test) | the จัดซื้อ tab (P-1) |
| `app/frontend/src/app/pos/stock/purchasing/**` (new) — `page.tsx` (redirect), `orders/page.tsx`, `orders/new/page.tsx`, `orders/[id]/page.tsx`, `orders/[id]/receive/page.tsx`, `receipts/page.tsx`, `receipts/cash-buy/page.tsx`, `suppliers/page.tsx`, `_components/`, `_hooks/`, `_lib/` (+ tests) | P-1 … P-13 |
| `app/frontend/src/app/pos/menu/_hooks/usePhotoUpload.ts` and its callers in `app/pos/menu/**` | presign function as a parameter (P-10) |
| `app/frontend/src/mocks/purchasing.ts` (new, + test) · `mocks/handlers.ts` | handlers + `window.__posMock.purchasing` (P-14) |
| `app/frontend/e2e/purchasing-orders.spec.ts` · `purchasing-receive.spec.ts` · `purchasing-receipts.spec.ts` (new) | AC 1–15 |
| `app/frontend/src/app/pos/menu/_components/editor/MenuEditor.test.tsx` | §12 only |
| `docs/features/purchasing/design.md` | last step: append " · **status: built — BRIEF-107**" inside the description cell of *Slices* rows ⑤ ⑥ ⑦, as row ② does |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/ui.md` | *Overview* · *Screens (boards)* · *Screen × State matrix* (all columns but Reorder) · *Action table* (all rows but "reorder list", "create POs from reorder", "send via LINE OA") · *Behaviour decisions* · *Spec decisions* PS1–PS3 · *Design gaps* PG1–PG4 | behaviour |
| `docs/features/purchasing/design-source/CD-18/project/Screen.dc.html` | markup: nav `:75-92`, PO list `:140-163`, PO editor `:164-198`, receive / cash buy `:199-256`, receipts `:257-287`, suppliers `:288-310`, send sheet `:321-334`, mark paid `:335-346`, cancel `:347-360`, cancel blocked `:361-371`, supplier drawer `:372-395`, Toast `:396-405` · data `:443-567` (PL, PE, MSG/SD, PAY/METH/RCV/CASH/RC, RP, SP, PAGES, TOASTS) · tabs `:581-583` | what to build, copy |
| same folder | `Po.dc.html`, `Receive.dc.html`, `CashBuy.dc.html`, `Receipts.dc.html`, `Suppliers.dc.html`, `Phone.dc.html`, `Journey1.dc.html`, `Journey2.dc.html` (which states each board mounts) | states |
| `docs/features/purchasing/design.md` | *Contracts* P2 (`:86-88`) · *Behaviour* X3 (conversion) | API, errors |
| `app/packages/contracts/src/schemas/purchasing.ts` | all | request / response shapes, client messages |
| `docs/briefs/BRIEF-106-stock-loss-screens.md` (on `main`) | §9 P-2 (tabs), P-9 (mocks) · §6 web conventions | the patterns this brief extends |
| `docs/briefs/BRIEF-099-stock-web-items-recipe.md` | §7 (run proof stack) | run proof |
| `docs/rules/frontend.md` | FE-06, FE-07, FE-20 … FE-23, FE-30 … FE-33, FE-50, FE-51 | limits |
| `docs/lessons.md` | L-002, L-003 | shared lists; fixtures that really run |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/mobile typecheck
```
Backend and mobile gates are run only to prove nothing outside the web moved (no file there changes).

## 6. Acceptance test plan  *(e2e)*
Step 0: write the three Playwright specs, run red, commit as `test(BRIEF-107): acceptance (red)` (test files only). **Every setup step asserts it worked** (L-003). Conventions as `stock-loss.spec.ts:1-40`: MSW mocks, 1280×1000 unless stated, role via `sessionStorage` `pos-mock-role`, GETs captured with `page.on("request")` (as `reports.spec.ts:4-8`), writes and controls through `window.__posMock.purchasing` (assert it exists first, so a missing control fails as an assertion), clipboard via `context.grantPermissions(["clipboard-read", "clipboard-write"])` + `navigator.clipboard.readText()`, screenshots with `reducedMotion: "reduce"` into `../../.field-kit/proof`. Mock data and ids = P-14 (`purchasingIds`, `stockIds`). "Today" in a spec = the Bangkok calendar date (`businessToday(new Date(), "00:00")` rule) — not the −6 h helper at `stock-loss.spec.ts:60-62`.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner · manager · staff | `/pos/stock` → tab · `/pos/stock/purchasing` · staff URL | tab text "จัดซื้อ"; URL `/pos/stock/purchasing/orders`; three sub-tab texts · redirect URL · "ไม่มีสิทธิ์" | orders |
| 2 | owner; `listMode` delay / empty / error for suppliers | `/pos/stock/purchasing/suppliers` | the three seed rows per P-3 · skeleton · empty copy · error + retry | orders |
| 3 | owner; `refuse: SUPPLIER_NAME_TAKEN` once | add, edit, empty name, taken name, archive | write log bodies per P-3; inline texts; archive POST | orders |
| 4 | owner; `pageSize` orders 3 | PO list, each chip, โหลดเพิ่ม | row texts per P-4; captured `status` queries; counts; second GET has `cursor` | orders |
| 5 | owner | new PO flows | write log body `{ supplierId: purchasingIds.charoenphol, note: null, lines: [{ inventoryItemId: JAMESON, qtyPurchaseUnits: "1", expectedUnitCost: "1050.00" }, { inventoryItemId: GIN, qtyPurchaseUnits: "2", expectedUnitCost: "700.00" }] }` (seed items have no purchase unit: unit ขวด, no "=" line; prefill = averageCost × 1 × 700); URL; Toast; three client errors with no write | orders |
| 6 | owner | edit PO-0013, cancel PO-0013, cancel PO-0011, open PO-0010 | PATCH body; cancel POSTs; Toast; disabled inputs on PO-0010 | orders |
| 7 | owner; `clipboardDeny` via `page.addInitScript` replacing `writeText` with a rejecting stub (second case); `refuse: PO_NOT_OPEN` once | send flows | send POST once; clipboard text equals the mock message; unsend POST; fallback copy; disabled + hint while dirty; PG1 Toast | orders |
| 8 | owner | receive PO-0011 | defaults; delta and shortfall texts; write log body (Gin omitted, `lineTotal "9480.00"`, `dueDate` = today + 30 computed in the test with the same Bangkok rule); URL `?new=`; Toast | receive |
| 9 | owner; `failOnce: receipt network`; `writeDelay 800`; `refuse: PO_NOT_OPEN` once | receive errors | inline + Alert texts, no write; pending label; same `clientKey` on the retry; PG1 Toast and URL | receive |
| 10 | owner; `photoFail` (second case) | `setInputFiles({ name: "receipt.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) })` as `menu-photo.spec.ts:8-12` | presign POST captured; body `photoKey` = mock key · error text; body `photoKey: null` | receive |
| 11 | owner | cash buy flows | write log body per AC 11; new-shop drawer creates and selects; client errors | receive |
| 12 | owner; `listMode` for receipts; `pageSize` receipts 3 (second case) | receipts, chips, โหลดเพิ่ม, `?new=` | row texts per P-11; captured `paid` queries; เลยกำหนด shows only R-overdue and, with page size 3, has followed every `cursor`; highlight | receipts |
| 13 | owner | mark paid today / yesterday | bodies `{}` / `{ paidAt }`; future day disabled | receipts |
| 14 | owner on ทั้งหมด; `refuse` cancelReceipt `RECEIPT_CANCEL_BLOCKED` once | cancel flows | POST; badge + Toast · blocked dialog with the P-14 message + link URL | receipts |
| 15 | owner at 1024×768 · 390×844 | each screen | truncation · bottom sheet full width · one-column receive / cash buy | receipts |

AC 16 is proved by the §12 commands; AC 17 by §5. All AC 1–15 cases fail red before the build (no purchasing route or mock exists).

## 7. Run proof  *(runproof)*
Stack, database, health polling and demo login as BRIEF-099 §7, with `bar_proof_107` in place of `bar_proof_099` in all four places (create, two `PGDATABASE`, drop). In the browser (a throwaway Playwright script is fine; not committed), demo login owner:
1. สต็อก › เพิ่มรายการ "Gin" (A, ml, ขวด 700, opening 0, หน่วยซื้อ ลัง = 12 ขวด).
2. สต็อก › จัดซื้อ › ผู้ขาย › เพิ่มผู้ขาย "เจริญผล ลิคเคอร์", เครดิต 30 วัน.
3. ใบสั่งซื้อ › สร้าง: Gin 1 ลัง @ 8,400.00 → บันทึกร่าง → ส่งใบสั่งซื้อ → คัดลอกข้อความ.
4. รับของ: got 1, price 8,400.00, ยังไม่จ่าย (due prefilled) → บันทึก.
5. รับของ / ใบเสร็จ: row ค้างจ่าย → จ่ายแล้ว (today).
6. Cancel that receipt.
After step 5 and after step 6:
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/o 'localhost:3011/api/inventory/items?q=gin' | jq '.data[0] | {quantityOnHand, averageCost}'
curl -s -b /tmp/o 'localhost:3011/api/purchasing/receipts' | jq '.data.items[0] | {paid, cancelledAt, total}'
curl -s -b /tmp/o 'localhost:3011/api/purchasing/orders' | jq '.data.items[0] | {poNo, status}'
```
Expected after 5: `quantityOnHand "8400.000"`, `averageCost "1.0000"` (8,400.00 ÷ 8,400 ml), `paid true`, `total "8400.00"`, PO `received`. After 6: `quantityOnHand "0.000"`, `averageCost "1.0000"` (nothing left → average kept, BRIEF-104 P-5), `cancelledAt` set, PO `sent`. Record raw output when a path returns `null`. Screenshots: one per screen AC from the e2e runs (mock data) at 1280 / 1024 / 390, plus one live screenshot of step 4's result.

## 8. UI  *(ui)*
`screens` — CD-18 rev 2: `suppliers` ·1–3, `po` ·1–4, `journey-1` ·3 (send sheet), `receive` ·1–5, `cash-buy` ·1–4, `receipts` ·1–6, `phone · 390` send sheet / receive / cash buy. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Board deviations decided here (P-12): no ต้องสั่ง sub-tab · no LINE OA state · no "จาก ต้องสั่ง" status line · PO filter "รับไม่ครบ" added · no "ครั้งก่อน" price · supplier columns "ส่งรายการ" and "ค้างจ่าย" and the drawer's "ส่งรายการ" list dropped · receipts stats tiles dropped · effect lines without average-cost projection · denied = the shared `RequirePermission` screen.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** none (`docs/features/purchasing/design.md` *Slices* status only, as every slice brief).
- **Pre-decided** (all *Cowork proposal (delegated)*, Field 2026-12-12 05:32 — Field confirms at audit, unless a Source says otherwise):
  - **P-1 Routes and tabs.** `StockTabs` gains tab `buy` "จัดซื้อ" (same label at 390), href `/pos/stock/purchasing/orders`, shown only when `can("purchasing:manage")`; on purchasing pages `current="buy"`. `/pos/stock/purchasing/page.tsx` → `redirect("/pos/stock/purchasing/orders")`. Sub-tabs: "ใบสั่งซื้อ" (`/orders`) · "รับของ / ใบเสร็จ" (`/receipts`) · "ผู้ขาย" (`/suppliers`); at 390 "PO" · "ใบเสร็จ" · "ผู้ขาย"; no ต้องสั่ง (⑧). Routes: `orders`, `orders/new`, `orders/[id]`, `orders/[id]/receive`, `receipts`, `receipts/cash-buy`, `suppliers` under `/pos/stock/purchasing/`. `pos-routes.ts` adds `{ pattern: /^\/pos\/stock\/purchasing(\/|$)/, needs: ["purchasing:manage"] }` **before** the `/^\/pos\/stock\/.+/` rule, with test lines. — Source: board tabs `Screen.dc.html:581-583` · route names Cowork.
  - **P-2 API wrappers** (`lib/api/purchasing.ts`, through `client.ts`, each response parsed with its `@bar/contracts` schema, FE-20/21): `getSuppliers`, `createSupplier`, `updateSupplier`, `archiveSupplier`, `getPurchaseOrders(query)`, `createPurchaseOrder`, `updatePurchaseOrder`, `sendPurchaseOrder`, `unsendPurchaseOrder`, `cancelPurchaseOrder`, `createReceiptImageUploadUrl(contentType)`, `createReceipt`, `getReceipts(query)`, `markReceiptPaid(id, body)`, `cancelReceipt(id)`. There is no `GET /purchasing/orders/:id`: `findPurchaseOrder(id)` pages `getPurchaseOrders({ limit: 100, cursor })` until the id is found or `nextCursor` is null (→ not found: "ไม่พบใบสั่งซื้อ" + back to the list). Query keys `["purchasing","suppliers"]`, `["purchasing","orders",{status}]`, `["purchasing","orders",id]`, `["purchasing","receipts",{filter}]` (FE-22); every write invalidates `["purchasing"]`; a receipt write also invalidates `["inventory"]`.
  - **P-3 Suppliers.** Rows from `getSuppliers()` (active only, by name — the API's order): name; contact "{contactName ?? "—"}" with sub "LINE {lineId}" or "ไม่มี LINE"; terms "เครดิต {n} วัน", `creditDays 0` → "เงินสด". Edit icon (aria-label "แก้ไข {name}") or row click → drawer. Drawer fields as board `:372-395` (name, contactName, phone, lineId, creditDays, note); empty optional inputs → `null`; `creditDays` integer 0–365, default 30 for เพิ่มผู้ขาย and 0 when opened from cash buy's "+ เพิ่มร้านใหม่"; client errors = the contract messages; `SUPPLIER_NAME_TAKEN` → "มีผู้ขายชื่อนี้แล้ว" under the name. "ปิดใช้งาน" (existing suppliers only) → confirm "ปิดใช้งาน {name}?" → archive. Toasts "บันทึกผู้ขายแล้ว" / "ปิดใช้งาน {name} แล้ว".
  - **P-4 PO list.** Chips ทั้งหมด (`counts.all`) · ร่าง (`draft`) · ส่งแล้ว (`sent`) · รับแล้ว (`received`) · รับไม่ครบ (`closed_short`) · ยกเลิก (`cancelled`), single-select, counts from the first page of the unfiltered response (they do not change with the filter). Row: เลขที่ `poNo`; ผู้ขาย `supplierName`; สถานะ badge draft "ร่าง" neutral · sent "ส่งแล้ว" accent · received "รับแล้ว" success · closed_short "รับแล้ว · ขาด" warning · cancelled "ยกเลิก" muted, sub-line "ส่ง {formatShortDateTime(sentAt)}" when `sentAt` (statuses other than draft); รายการ = line `itemName`s joined " · " (truncated); ยอด `formatTHB(expectedTotal)`; วันที่ = Bangkok date of `createdAt` via `formatShortDate`. Row click → `orders/[id]`. No row highlight (P-12).
  - **P-5 PO editor.** Header: breadcrumb "จัดซื้อ › ใบสั่งซื้อ › {poNo or "ใหม่"}", title "{poNo} · {supplierName}", status badge as P-4. Supplier: select of active suppliers (new PO only; fixed afterwards — shown as the board's line "{name} · {contact} · LINE {lineId} · เครดิต {n} วัน"). Lines: "เพิ่มรายการ" opens an item picker of active stock items not already on the PO (`getInventoryItems()`); per line: name + meta "{purchaseUnit} = {unitsPerPurchase trimmed} {base word}" (no meta without `purchaseUnit`); qty in purchase units (contract rule, error "มากกว่า 0"); **unit label** = `purchaseUnit ?? containerName ?? UNIT_WORDS[unit]` and **base word** = `containerName ?? UNIT_WORDS[unit]` (`UNIT_WORDS` from `@/lib/stock/quantity`), used everywhere in this brief; "= {qty × unitsPerPurchase} {base word}" only with `purchaseUnit`; price per purchase unit prefilled on add with `averageCost × (unitsPerPurchase ?? 1) × (containerSize ?? 1)` rounded half-up to 2 dp (empty when `averageCost` is null; may stay empty → `expectedUnitCost: null`); line total = qty × price (P-7 rounding) or "—"; remove icon; รวม = Σ line totals. Note "ข้อความถึงผู้ขาย (ไม่บังคับ)" → `note` (empty → null). Hint under the lines: "ราคาตั้งต้นจากต้นทุนเฉลี่ย · ราคาจริงกรอกตอนรับของ". Actions on draft / sent: "บันทึกร่าง" (POST new / PATCH existing; on sent the label is "บันทึก"), "ส่งใบสั่งซื้อ", "รับของ" (link to `orders/[id]/receive`), and "ลบร่าง" (draft) / "ยกเลิกใบสั่งซื้อ" (sent) → confirm "ยกเลิก {poNo}?" → cancel. received / closed_short / cancelled → all inputs disabled, no actions. Body = `{ supplierId, note, lines: [{ inventoryItemId, qtyPurchaseUnits, expectedUnitCost }] }` in the order shown (DR-049: the server keeps request order). Client errors (no request): "เลือกผู้ขาย", "เพิ่มอย่างน้อย 1 รายการ", per-line "มากกว่า 0" + the board Alert. 400 → form-level Alert with the API message.
  - **P-6 Send sheet.** "ส่งใบสั่งซื้อ" is disabled while the form has unsaved changes (hint "บันทึกก่อนส่ง") and on a new, unsaved PO. Tap → one `sendPurchaseOrder(id)` (draft → sent; on a sent PO the server returns the message again) → sheet title "ส่ง {poNo} ถึง {supplierName}", the `message` in a read-only text area, hint "คัดลอกแล้ววางในแชท LINE ของ{contactName ?? "ผู้ขาย"}{lineId ? " (" + lineId + ")" : ""} · ส่งแล้ว เลิกทำได้". Primary "คัดลอกข้อความ" → `navigator.clipboard.writeText(message)` → sheet closes, Toast "คัดลอกแล้ว · {poNo} ส่งแล้ว", body "วางในแชท LINE ได้เลย", action "เลิกทำ" → `unsendPurchaseOrder` → Toast "{poNo} กลับเป็นร่างแล้ว" (the undo is offered only when this tap moved the PO from draft). Clipboard rejects → the text area content is selected, inline "คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง", sheet stays. Second button "แชร์…" only when `typeof navigator.share === "function"` → `navigator.share({ text: message })`; a cancelled share is silent. Closing the sheet without copying → Toast "{poNo} ส่งแล้ว" + เลิกทำ (same rule). `PO_NOT_OPEN` → Toast danger "ใบสั่งซื้อนี้ปิดแล้ว", PO queries refetched, navigate to the list (PG1).
  - **P-7 Money maths** (`_lib/`, unit-tested, no floats): BigInt through `@/lib/stock/decimal` (`toScaled(qty, 3)`, `toScaled(price, 2)`, `toFixedScaled`) — the contract allows 9-digit quantities and 10-digit prices, past 2^53; `lineTotal = round_half_up(qty_scaled3 × price_scaled2 / 1000)` at scale 2; totals = `sumMoney` (or the same BigInt sum); the P-5 price prefill uses the same helpers (average cost at scale 4). Contract input strings: qty without trailing zeros (`"1"`, `"2.5"`), money with 2 dp (`"9480.00"`).
  - **P-8 Receive and cash buy forms.** One form component with two modes (board `RC`). Receive: lines = PO lines in order, columns สั่ง "{qtyPurchaseUnits trimmed} {unit label}", ได้รับ (default = ordered), ราคา / หน่วยซื้อ (default `expectedUnitCost`, may be empty), รวม. Flag per line: got = ordered "ครบ" success · got < ordered "ขาด {diff} {unit label}" warning (row warning background) · got > ordered "เกินที่สั่ง {diff} {unit label}" warning; price ≠ `expectedUnitCost` (non-null) → "{+|−}฿{|diff|} จากราคาที่สั่ง". Lines with got 0 are left out of the body; no line can be added. Cash buy: ร้าน select = active suppliers + "+ เพิ่มร้านใหม่" (opens the P-3 drawer with creditDays 0; on save the new supplier is selected) and may stay empty (`supplierId: null`, row shows "—"); lines start with one empty row, "เพิ่มบรรทัด" adds, a remove icon deletes (not the last); line picker = active stock items "{name} · {unit label}" + "ค่าใช้จ่าย (ไม่นับสต็อก)"; a stock line has จำนวน (purchase units) + ราคารวม; an expense line has รายละเอียด + ราคารวม; one stock item per form (picker hides items already used). Payment: radios ยังไม่จ่าย / จ่ายแล้ว and method โอน / PromptPay (`transfer`) · เงินสด (`cash`). Defaults — receive: supplier `creditDays > 0` → ยังไม่จ่าย, due = `addDays(bangkokToday, creditDays)`, else จ่ายแล้ว; method transfer. Cash buy: จ่ายแล้ว · เงินสด; ยังไม่จ่าย shows an empty date ("ใส่วันครบกำหนด"). `bangkokToday` = `businessToday(new Date(), "00:00")` — the calendar date in Asia/Bangkok, the API's overdue rule (`receipt.sql.ts:55`), not the venue cutoff. A new `_lib` helper `bangkokDateOf(iso)` gives the Bangkok `YYYY-MM-DD` of an instant (`createdAt`, `receivedAt`, `paidAt`, `cancelledAt`) for `formatShortDate`. Effect box (simplified, P-12): receive "{name} +{got × (unitsPerPurchase ?? 1)} {base word}" per saved line, then "{poNo} ปิด" or "{poNo} ปิด · ขาด {n} รายการ (ไม่ตามต่อ)"; cash buy "{name} +{qty} {unit label}" per stock line, "{description} ฿{x} → ค่าใช้จ่าย" per expense line, then "จ่ายแล้ว · {method label} ฿{total}" or "ค้างจ่าย ครบกำหนด {formatShortDate(due)}". Client errors (no request): got empty "ใส่จำนวน"; price empty on a saved line / any cash line "ใส่ราคา"; cash stock line qty empty or 0 "มากกว่า 0"; expense description empty "กรุณากรอกรายละเอียด"; line kind not picked "เลือกรายการ"; ยังไม่จ่าย without date "เลือกวันที่"; receive with every got 0 "ต้องได้รับอย่างน้อย 1 รายการ"; plus Alert "ยังบันทึกไม่ได้ — แก้ {n} จุด". Body: every key always present — `{ clientKey, source, poId, supplierId, lines, paymentMethod, paid, dueDate, photoKey }`; `poId` null on cash buy, `supplierId` null on receive (and on a cash buy with no shop); `dueDate` is `null` when `paid`, else `YYYY-MM-DD`; `photoKey` null without a photo. `clientKey` = `generateUuid()` (`@/lib/utils/uuid`) per opened form, kept across retries, new after success. Pending → button "กำลังบันทึก…", form locked. Network / 5xx → Toast danger "บันทึกไม่สำเร็จ ลองอีกครั้ง", form kept. 400 → form-level Alert with the API message. `PO_NOT_OPEN` → PG1 as P-6. Footer note per mode as `RC.note` (board `:522`).
  - **P-9 After save.** Navigate to `/pos/stock/purchasing/receipts?new=<receipt id>` and Toast — receive: title "รับของแล้ว · {poNo} {"ปิด" | "ปิด · ขาด {n} รายการ"}", body "ค้างจ่าย ฿{total} ครบกำหนด {formatShortDate(due)}" or "จ่ายแล้ว ฿{total}"; cash buy: "บันทึกซื้อหน้าร้านแล้ว", body "฿{total} · {"จ่ายแล้ว " + method label | "ค้างจ่าย"}". No Toast action.
  - **P-10 Photo.** `usePhotoUpload` takes the presign function as its first argument (`usePhotoUpload(createImageUploadUrl, onDone)` in the menu callers; `createReceiptImageUploadUrl` here); nothing else in the hook changes; `uploadToS3` is reused from `lib/api/menu.ts`. Photo is optional on both modes: empty → "แนบรูปใบเสร็จ (ไม่บังคับ)"; done → thumbnail + "เปลี่ยนรูป"; error → "อัปโหลดรูปไม่สำเร็จ · บันทึกได้โดยไม่มีรูป" + retry, and the form saves with `photoKey: null`. While a photo uploads, the save button is disabled.
  - **P-11 Receipts.** Header button "ซื้อหน้าร้าน" → `receipts/cash-buy`. Chips: ทั้งหมด (`counts.all`) · ค้างจ่าย (`counts.unpaid`) · เลยกำหนด (`counts.overdue`) · จ่ายแล้ว (no count) — queries per AC 12; counts from the unfiltered first page. There is no overdue query: เลยกำหนด fetches `getReceipts({ paid: "false", limit: 100 })` and follows `nextCursor` until null, then keeps rows with `dueDate < bangkokToday`; no โหลดเพิ่ม on that chip. Row: วันที่ = Bangkok date of `receivedAt` (`formatShortDate`); ที่มา `po.poNo` or "ซื้อหน้าร้าน"; ผู้ขาย / ร้าน `supplierName ?? "—"`; ยอด `formatTHB(total)`; การจ่าย: cancelled → badge "ยกเลิก" muted, sub "ยกเลิก {Bangkok date of cancelledAt}", no actions · paid → "จ่ายแล้ว" success, sub "{method label} · {Bangkok date of paidAt}" · unpaid, `dueDate < bangkokToday` → "เลยกำหนด {days} วัน" danger, sub "ครบกำหนด {due}" · unpaid → "ค้างจ่าย" warning, sub "ครบกำหนด {due}". Actions: unpaid → button "จ่ายแล้ว"; not cancelled → icon button, aria-label "ยกเลิกใบรับ {label}", label = `poNo`, or "ซื้อหน้าร้าน {date}". Mark-paid dialog (board `:335-346`): summary line "{label} · {supplier} · ฿{total} · {status text}", a HeroUI `DateField` labelled "วันที่จ่าย" inside `I18nProvider locale="en-GB"` as `CustomRange.tsx:19-35`, default `bangkokToday`, `maxValue={parseDate(bangkokToday)}`; method read-only "วิธีจ่ายตามใบรับ: {method label} — แก้ไม่ได้"; today → body `{}`, earlier → `{ paidAt: "<date>T12:00:00+07:00" }` → Toast "บันทึกจ่ายแล้ว · {label}". Cancel confirm (`:347-360`): title "ยกเลิกใบรับ {label}?", sub "{supplier} · ฿{total} · รับ {date}", body "ใบรับนี้ถูกทำเครื่องหมาย ยกเลิก — ประวัติยังอยู่ในรายการรับของ" + the D2 note; no stock projection (P-12). `RECEIPT_CANCEL_BLOCKED` → dialog title "ยกเลิกใบรับ {label} ไม่ได้", body = the API error message, buttons "ปิด" and "ไปที่ปรับยอดสต็อก" (`/pos/stock/loss`). `?new=<id>` highlights that row (accent-soft).
  - **P-12 Board deviations** (no API behind them): listed in §8, plus no PO-list row highlight (receipts keep theirs via `?new=`). Copy changed by them: PO editor hint (P-5), price delta "จากราคาที่สั่ง" (P-8).
  - **P-13 Sizes.** PO list, PO editor, receipts, suppliers: desktop / tablet, checked at 1280 and 1024 (names truncate, full in inputs); not laid out for 390 (the board has no phone frame for them). Send sheet: centred 560 px dialog ≥ 1024, full-width bottom sheet at 390. Receive and cash buy: two columns ≥ 1024 (`RC.cols`), one column at 390 with each line as a card (board `phone · 390`).
  - **P-14 Mocks** (`mocks/purchasing.ts`, registered in `handlers.ts` and on `posMockControls.purchasing`). Uses only the existing stock seed items (`stockIds` Jameson, Gin, Syrup, ปีกไก่; no change to `stockSeed`, so other specs hold). Exports `purchasingIds` (UUIDs `b0000000-0000-4000-8000-0000000000NN`: suppliers 01–04, POs 11–15, receipts 21–24) with keys `charoenphol`, `changthong`, `market`, `makro`, `po9` … `po13`, `rUnpaid`, `rCash`, `rOverdue`, `rPaid`. Suppliers (the API orders by name): เจริญผล ลิคเคอร์ (คุณเอ็ม, LINE @charoenphol-sales, 30), ช้างทอง ดิสทริบิวชั่น (คุณนก, LINE @changthong-keg, 7), ตลาดสดหน้าซอย (no contact, no LINE, 0), แม็คโคร สาขาลาดพร้าว (no contact, no LINE, 0). PO lines carry `purchaseUnit "ลัง"`, `unitsPerPurchase "12.000"`, `containerName "ขวด"`, `unit "ml"` unless stated. POs (newest first): PO-0013 draft ช้างทอง (Syrup 2, no purchase unit, `containerName null`, ฿100.00) · PO-0012 draft เจริญผล (Jameson 1 ลัง @ 9,360.00) · PO-0011 sent เจริญผล (Jameson 1 ลัง @ 9,360.00, Gin 2 ลัง @ 8,400.00) · PO-0010 closed_short เจริญผล (Jameson 1 @ 9,360.00, Gin 1 @ 8,400.00, total 17,760.00, sent) · PO-0009 cancelled เจริญผล (Jameson 1 @ 9,360.00). Send returns a fixed Thai message built like board `MSG`. Receipts: R-unpaid (PO-0010, due `bangkokToday + 30`), R-cash (paid, cash), R-overdue (unpaid, due `bangkokToday − 7`), R-paid (transfer) — dates computed at load, so the overdue rule always holds. Handlers update state (PO status after receive: every PO line received ≥ ordered → `received`, else `closed_short`; cancel receipt → `cancelledAt`, PO `sent`), replay a receipt by `clientKey`, and append writes (method, url, body, idempotency key) to the shared write log (`logWrite`, writes only). Surface, mirroring `stockMockControls` (`mocks/inventory.ts:257`): `posMockControls.purchasing = { control(v), writes() }`, `writes()` = the shared `MockWrite[]`, `v` one of `{ kind: "listMode", screen: "suppliers" | "orders" | "receipts", mode: "delay" | "empty" | "error" | null }` · `{ kind: "pageSize", screen: "orders" | "receipts", value: number }` · `{ kind: "writeDelay", ms: number }` · `{ kind: "failOnce", op: "receipt" | "send" | "markPaid", value: "network" }` · `{ kind: "refuse", op: "supplier" | "send" | "receipt" | "cancelReceipt", code: "SUPPLIER_NAME_TAKEN" | "PO_NOT_OPEN" | "RECEIPT_CANCEL_BLOCKED" }` (once) · `{ kind: "photoFail" }` (the presign answers 500). Error messages = the API's: `RECEIPT_CANCEL_BLOCKED` → copy the exact string from `receipt-canceller.service.ts:88`. The presign handler is `POST */api/purchasing/receipts/image-upload-url` returning the `mocks/menu.ts:210-214` shape on `mockBucket` (the S3 POST handler there is reused). Own `json()` helper (importing it from `handlers.ts` makes a cycle, `inventory.ts` note) and own `resetPurchasing()`, called wherever `resetInventory()` is. `logWrite` stores `idempotencyKey: null` for receipts (they key by body `clientKey`) — expected. `mocks/purchasing.test.ts` covers each control.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent, sonnet, with only Rev 1 and the repo at `origin/main` `8d60034`, 2026-12-12). No hard flag → no BR-10 agent. Confirmed against the repo: `apiGet/apiPost/apiPatch` (`client.ts:150-175`), every purchasing schema, `ImageUploadUrlSchema` (`menu-write.ts:28-31`), `uploadToS3` (`menu.ts:77`), `mockBucket` (`mocks/menu.ts:109`), error codes `PO_NOT_OPEN` / `SUPPLIER_NAME_TAKEN` / `RECEIPT_CANCEL_BLOCKED` (`errors.ts:50-57`), manager mock role holds `purchasing:manage` (`mocks/permissions.ts:24`), `RequirePermission` gates by path, list shapes / orders / counts as P-4 and P-11, `IsoDateTimeSchema` accepts `+07:00`, PO → `sent` after a receipt cancel (`receipt-canceller.service.ts:96`), run-proof arithmetic (`average-cost.ts:46-48, 73-76`), MenuEditor has 10 `userEvent.setup()` calls and the filter matches only that file.

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 3 new specs | `__posMock.stock` pattern `stock-loss.spec.ts:28-55` ✓ · Playwright chromium, clipboard grant ✓ | mock control surface, fixed ids, AC 5 prices, photo fixture, "today" rule → **P-14 surface + `purchasingIds`, AC 5 body, AC 10 inline buffer, §6 today rule** |
| 1 | `MenuEditor.test.tsx` | 10 calls ✓ | timing reporter → **§12 note `--reporter=verbose`** |
| 2 | api, `_lib`, mocks, photo hook | helpers ✓ · `usePhotoUpload` one caller (`MenuEditor.tsx:40`) | UUID in non-secure origin → **`generateUuid`** · calendar today / instant → date → **`bangkokToday`, `bangkokDateOf`** · raw unit enum → **`UNIT_WORDS`** · 2^53 overflow → **P-7 BigInt** · mock `json()` cycle, reset → **P-14** |
| 3 | routes, tabs, suppliers | `pos-routes.ts:14-15` ✓ · `StockTabs.tsx` ✓ · HeroUI Tabs / AlertDialog / Select / Toast ✓ | — |
| 4 | PO list, editor, sheet | send result `{order,message}` ✓ | PO highlight → **removed (P-4, P-12)** · AC 7 vs P-6 → **AC 7 URL** · PO-0010 / PO-0009 / PO-0011 line data → **P-14** |
| 5 | receive, cash buy, photo | draft or sent PO receivable (`receipt-recorder.service.ts:103`) ✓ | `dueDate` / `photoKey` required-nullable → **P-8 body** · แม็คโคร / หมูยอ not seeded → **P-14 4th supplier, AC 11 ปีกไก่ 3 @ 360.00** |
| 6 | receipts | no overdue query param | overdue paging → **P-11 follow every `paid=false` page** · cancelled rows only under ทั้งหมด → **AC 14, §6** · mark-paid date control → **P-11 `DateField` "วันที่จ่าย"** · blocked message → **P-14 exact API string** |
| 7 | 1024 / 390 | `useIsPhone` ✓ | truncation check → **AC 15** |
| 8 | gates, proof, design.md | arithmetic ✓ | DB name substitution → **§7** · status cell → **§4 design.md row** |

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook split and file names | inside `app/frontend/src/app/pos/stock/purchasing/` (+ `_lib` tests); FE-30 … FE-33. Expected shape: `PurchasingSubTabs`, `SupplierDrawer`, `PoEditor` + `PoLines`, `SendSheet` + `useSendPo`, `ReceiptForm` (two modes) + `LineCard` + `PaymentFields` + `ReceiptPhoto` + `EffectBox` + `useReceiptForm`, `ReceiptsTable`, `MarkPaidDialog`, `CancelReceiptDialog` |
| Sub-tab control | HeroUI `Tabs` (secondary) or segmented buttons; links, keyboard reachable |
| Spec file split | the three files in §4; each AC in the file named in §6 |

Whole-brief checks:
| # | Check | Evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | frontend `test`, `test:e2e` (`package.json`); contracts / backend / mobile as BRIEF-106 §5 | pass |
| B | Depends-on merged · overlap | BRIEF-091 / 098 / 104 / 106 / 105 merged (`8d60034`); no brief in flight | pass |
| C | Design snapshot vs frontend | CD-18 snapshot present; no purchasing screen on `main` | pass |
| D | Run proof + screenshots feasible | demo login; opening 0 allowed (`OpeningFields.tsx`); jq paths `.data[0]`, `.data.items[0]`; arithmetic checked | pass |
| E | Read list sections exist | ui.md sections, board line ranges, design.md `:86-88`, BRIEF-106 / 099 sections, FE IDs, L-002 / L-003 | pass |

`Reviewed: subagent · general-purpose (sonnet) · BR gaps 20 closed · 2026-12-12`. The builder walks again at `execute` §1b.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the three Playwright specs (§6); run red; commit the lock `test(BRIEF-107): acceptance (red)`. | red output in handoff; lock pushed |
| 1 | Chore §12 (its own commit, exact message). | §12 *Done when* |
| 2 | `lib/api/purchasing.ts` (P-2) + `_lib` maths (P-7, P-5 price prefill, P-8 flags, overdue days) + mocks (P-14) + `usePhotoUpload` parameter (P-10, menu tests green) | unit green |
| 3 | Routes, `pos-routes` rule, `StockTabs`, sub-tabs, redirect (P-1); suppliers list + drawer (P-3) | AC 1–3 green |
| 4 | PO list (P-4) + editor (P-5) + send sheet (P-6) | AC 4–7 green |
| 5 | Receive + cash buy + photo (P-8 … P-10) | AC 8–11 green |
| 6 | Receipts, mark paid, cancel (P-11) | AC 12–14 green |
| 7 | 1024 / 390 (P-13) | AC 15 green; full frontend suites green |
| 8 | Gates (§5) + run proof (§7) + screenshots + `design.md` ⑤ ⑥ ⑦ status | all green, proof recorded |

## 12. Chore — ลด flake ของ MenuEditor.test.tsx (CI timeout 15s)  *(Field, in session, 2026-12-12 — verbatim except the Out-of-scope heading, reworded for `check-brief.sh`)*
Context
- CI fail: `@bar/frontend#test` → `src/app/pos/menu/_components/editor/MenuEditor.test.tsx:58` "creates an item with two price options, a station and an add-on group" — Error: Test timed out in 15000ms. (83/84 files ผ่าน, รันบน 2-vCPU GitHub runner)
- Root cause: test ทำ user.type/user.click ~10 ครั้งบน HeroUI/React Aria และ `userEvent.setup()` ใช้ default `delay: 0` ซึ่งยังรอ setTimeout 1 รอบต่อ action พอ CPU ถูกแย่งบน CI ทั้ง sequence จึงเกิน testTimeout

Change (ทำเท่านี้)
1. ใน MenuEditor.test.tsx เปลี่ยน `userEvent.setup()` เป็น `userEvent.setup({ delay: null })` ในทุก test ของไฟล์นี้ (ไฟล์เดียวกัน, ไม่ต้องสร้าง helper ใหม่)
2. ห้ามแก้ assertion, mock, MSW handler หรือ testTimeout

Out of scope (ห้ามทำ — ต้องแตะ → flag เป็น DR)
- vitest.config.mts (ไม่ปรับ testTimeout/worker)
- package.json / dependency ใด ๆ
- test ไฟล์อื่น, component code

Verify (ต้องรายงาน command + exit code)
1. Baseline ก่อนแก้: `pnpm --filter @bar/frontend exec vitest run MenuEditor` → จดเวลารวมของ test ที่ช้าสุด
2. หลังแก้: รันคำสั่งเดิมอีกครั้ง → ทุก test ต้องผ่าน และเวลาต้องไม่แย่กว่าเดิม
3. รันซ้ำ 3 รอบเพื่อดูว่าไม่ flake
4. `pnpm --filter @bar/frontend test` ทั้ง package ต้องเขียว + lint/typecheck ผ่าน

Stop conditions
- ถ้า test ไหนเริ่ม fail หลังใส่ `delay: null` (เช่น React Aria ต้องการ tick ระหว่าง action) ให้ revert เฉพาะ test นั้น แล้วรายงานชื่อ test + error — อย่าแก้ด้วย waitFor/timeout เอง
- ถ้ายังแดงหลังแก้ 2 ครั้ง → stop แล้วรายงาน (Hard rule 4)

Done when
- 1 commit: `test(frontend): use delay null in MenuEditor user events to cut CI timeout flake`
- รายงานเวลา before/after ของ MenuEditor.test.tsx

Notes for the executor: per-test timings with `pnpm --filter @bar/frontend exec vitest run MenuEditor --reporter=verbose`. The vitest filter `MenuEditor` also matches `MenuEditorScreen` tests if any exist; report the timing of `MenuEditor.test.tsx` itself. The `fillNewItem(user: ReturnType<typeof userEvent.setup>)` helper type (`:51`) needs no change.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork, unattended — Field: "make it big brief i'm gonna let agent run and rest"). ⑤ ⑥ ⑦ in one brief + the MenuEditor chore Field sent with the request. |
| 2 | 2026-12-12 | Dry Run (fresh agent, 20 gaps) closed: mock control surface and `purchasingIds`; seed data for every PO and a 4th supplier; AC 5 / AC 11 bodies; `dueDate` / `photoKey` always present; `generateUuid`; Bangkok calendar today + `bangkokDateOf`; `UNIT_WORDS`; BigInt money maths; overdue chip pages every `paid=false` page; mark-paid `DateField`; exact blocked message; AC 7 URL; PO highlight dropped; inline photo buffer; run-proof DB name; design.md status cell; BRIEF-105 merged. |
| 3 | 2026-12-12 | Ready — Cowork under Field's delegation (2026-12-12 05:32, unattended run: "make it big brief i'm gonna let agent run and rest"). All P-items are Cowork proposals for Field to confirm at audit; no protected file is unlocked. |
