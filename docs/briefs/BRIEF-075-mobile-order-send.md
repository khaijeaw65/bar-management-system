# BRIEF-075 — Staff app: take order ② — send the order, retry safely, sold-out / closed / no-permission (M6b)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Field wrote the brief and first design · from Ready, Metee decides everything on this brief inside `app/mobile/**` / `app/frontend/**` — dependencies, design, scope / AC, brief edits, locked-e2e changes — with `Approved-by: Metee (session \| e2e-change \| decision)` and an *Owner approvals* row (DR-064) · Field keeps backend, contracts, schema, server-side auth / payment, architecture, FRD scope and the merge |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (cart·1–11, §4 "Send order" row; leave board replaced by C2 — `ui.md` is the current source) · Backlog: none — DR-009 "take order S1" · demo "phone order → POS live" |
| **Status** | Ready · **Revision** 5 |
| **Depends on** | BRIEF-074 merged ✅ (#180 — cart store, item sheet, menu route, `OrderFab`) · BRIEF-059 merged ✅ (#158 — `useMyPermissions`, `order.created` Toast) · BRIEF-012 merged ✅ (place-order API) · BRIEF-022 merged ✅ (client, `expo-crypto`) · **Unblocks** BRIEF-076, BRIEF-095 |
| **Sections on** | `e2e` `ui` `runproof` `guard` |
| **UI** | screens — CD-14 rev 5 (approved 2026-10-10, snapshot `docs/design/source/CD-14/`); leave behaviour per §9 C2, copy additions per §9 C6 (no new board) |
| **Run with** | build: standard / high (hard flag concurrency/tx) · audit: strongest / high (hard flag) |
| **Flags** | concurrency/tx (idempotent send — retry must never duplicate) · new pattern (safe send) — hard flags 1 |

## 1. Goal
The waiter taps "ส่งออเดอร์" and the order reaches the bar queue and the POS within ~2 s. A flaky network never makes a double order, and every failure (sold out, table closed, permission removed) tells the waiter what to do next while keeping the cart (CD-14 J1 E7, cart·3–11). Only staff allowed to take orders see "+ ออเดอร์".

## 2. Scope
### In
- **FAB permission gate** (074 §9 B1 hand-over, R6): new `OrderFabGate` renders 074's `OrderFab` only when `useMyPermissions()` has succeeded and `data.permissions` contains `orders:create`; hidden while loading and on error. `orders.tsx` mounts `<OrderFabGate />` at **all three** current `<OrderFab />` mounts (`orders.tsx:31, 50, 74`). `OrderFab` itself unchanged (074's locked AC 1 test stays green).
- **Send** — primary lg "ส่งออเดอร์" in the cart sheet → `POST /visits/:visitId/orders` (body `PlaceOrderRequestSchema` from the visit's cart, void lines excluded, header `Idempotency-Key`). One in-flight send per visit (ref guard in `usePlaceOrder` — three taps in one tick send once). Pending label "กำลังส่ง…".
- **Edit lock** (§9 C5): while a send is pending, and after an **ambiguous** failure (no response / timeout / 5xx / `409 CONFLICT`), the cart is locked — stepper, ✕, name chips, adding items and "ทิ้งตะกร้า" excepted — until "ลองส่งอีกครั้ง" succeeds or the waiter discards the cart. CD-14 cart·3 "ล็อกการแก้ไข".
- **Idempotency key** (CD-14 §4): `CartState.idempotencyKey: string | null` per visit. Any edit sets it to `null`; the send hook uses `key = cart.idempotencyKey ?? Crypto.randomUUID()`, dispatches `setKey`, and sends with that local `key` (the reducer never calls `randomUUID` — it stays pure). "ลองส่งอีกครั้ง" reuses the key (edits are locked, so it cannot change). 201 clears cart and key. New key only after a non-ambiguous failure the waiter fixes by editing (void-line removal, `IDEMPOTENCY_KEY_REUSED`).
- **Timeout:** `placeOrder` sets a per-request timeout of 15 s (not on the shared client); a timeout surfaces as `ApiError` status 0 `NETWORK_ERROR` (`client.ts:141`) → the network row.
- **Success 201** → the visit's cart and key are cleared in the store (even if the route unmounted meanwhile — §9 C7) · `invalidateQueries` `QUEUE_KEY` and the visit-tickets prefix (no Toast, no highlight from this path) · if the route is still mounted: `requestQueueFilter('pending')` then navigate to the orders tab (explicit navigate, not `router.back()` — 076 adds a Tables-tab entry) · Toast "ส่งออเดอร์ {seat} แล้ว · {n} รายการ" / "{orderTag(orderNumber)} · ฿{formatMoney(total)}" — seat from the route `seat` param (fallback `order.tickets[0]?.seat.label`, else "ส่งออเดอร์แล้ว · {n} รายการ"); n = cart item count (quantity sum) captured before clearing.
- **Own-order Toast skip** (race-free): in `useStaffRealtime` `onOrderCreated`, skip the "ออเดอร์ใหม่" Toast when `payload.createdBy?.staffId === getSession()?.id` (both defined); keep `markNewOrder` (card highlight). Session id missing → Toast shows (harmless).
- **Failures** (copy per §9 C6; CD-14 §6 for the rest):
  | Response | UI | Cart / key |
  |---|---|---|
  | no response / timeout / 5xx / `409 CONFLICT` | Alert cart·6 "ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง" / "ตะกร้ายังอยู่ครบ — ส่งซ้ำจะไม่เกิดออเดอร์ซ้ำ" + "ลองส่งอีกครั้ง" | kept · locked · **same key** |
  | `409 ITEM_UNAVAILABLE`, `data.details[] {variantId, reason}` | matching lines void: "หมดแล้ว — ลบออกเพื่อส่งต่อ" (`sold_out`, `out_of_stock`) / "หมดเวลาโปร — ลบออกเพื่อส่งต่อ" (`out_of_window`); Alert cart·5 "มีรายการที่หมดแล้ว {n} รายการ" / "ลบออกก่อนจึงจะส่งได้" when any line is `sold_out` / `out_of_stock`, else cart·9 with body "โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน"; send disabled until every void line is removed | kept · unlocked · new key after the removal |
  | `409 INVALID_STATE_TRANSITION` · `404 NOT_FOUND` | Alert cart·7 "โต๊ะนี้ถูกปิดแล้ว" / "ออเดอร์ไม่ถูกส่ง เลือกโต๊ะใหม่จากคิวออเดอร์" + "กลับไปคิวออเดอร์"; send disabled (state kept in `CartState`, survives leave / reopen) | cleared when "กลับไปคิวออเดอร์" is tapped |
  | `403` | Alert cart·11 "บัญชีนี้ไม่มีสิทธิ์ส่งออเดอร์แล้ว" / "ตะกร้ายังอยู่ — ให้ผู้จัดการตรวจสิทธิ์ หรือให้พนักงานอื่นส่งแทน"; send disabled; invalidate `PERMISSIONS_KEY` once; send re-enabled when the refetched permissions contain `orders:create` | kept |
  | `409 IDEMPOTENCY_KEY_REUSED` | network row, then a new key | kept |
  | any other 4xx (400 `VALIDATION_ERROR`, 422, 429 …) | Alert with the server `error.message`, **no** retry button | kept · unlocked · edits allowed (new key) |
- **`markUnavailable(cart, lines)`** exported from `src/lib/order/cart.ts` (BRIEF-095 reuses it).
- **`ApiError.data`** — optional 4th constructor arg in `client.ts`, filled from `error.response.data` (`:140`). Screens branch on `error.code` only.
- **Charge items** (`itemType='charge'`, §9 C1): `isOrderable` (`lib/order/menu-list.ts:42`) and `MenuRow` allow them; the item sheet titles the name chips "คิดกับใคร?" (new `NamePicker` label prop); "เพิ่มลงตะกร้า" disabled while no name is chosen and FieldError "ค่าบริการต้องระบุชื่อลูกค้า" shown at once. `NewCartLine` carries `itemType`; the cart line shows chip "ค่าบริการ".
- **Leave keeps the cart** (§9 C2): header back → queue, no dialog; cart stays in `CartProvider` (074 B5). Android back needs no code (native stack back). Leaving mid-send: §9 C7.
- **Discard** — "ทิ้งตะกร้า" (danger) in the cart sheet → Dialog "ยกเลิกตะกร้า?" / "รายการในตะกร้าจะไม่ถูกส่ง" · "อยู่ต่อ" · danger "ทิ้งตะกร้า" → visit's cart and key cleared · queue.

### Out (do NOT build here)
- Open a free seat, join dialog, "สั่งออเดอร์" from the summary sheet → BRIEF-076 · live menu, promo labels → BRIEF-095.
- Undo after add, rate-limit notice, persisting the cart across restarts (R7).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call / event | Permission | Body / returns |
|---|---|---|
| `POST /visits/:visitId/orders` + header `Idempotency-Key: <uuid>` | `orders:create` | `PlaceOrderRequest` → `201 Order` · replay → same `Order` (no second `order.created`) · errors above |
| WS `order.created` | — | `OrderSchema` incl. `createdBy {staffId, displayName} \| null`, `visitId` |
- `orderedByName` / `notes`: `null` when empty, never `''` (`orders.ts:152-153`). Key: `z.uuid()`; a missing header silently skips idempotency (`idempotency-key.ts:4-9`) — always send it.
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Cart T3 (2× ช้างดราฟต์ + 1× โอลด์แฟชั่น) → ส่งออเดอร์ | one `POST /visits/{id}/orders`, body passes `PlaceOrderRequestSchema`, header a UUID; 201 → orders tab on filter ใหม่ + Toast "ส่งออเดอร์ T3 แล้ว · 3 รายการ"; T3's cart empty; `order.created` with `createdBy.staffId` = own id → no "ออเดอร์ใหม่" Toast (another id or null → Toast) |
| 2 | Send tapped 3 times fast · edit tried while pending | one request · edits ignored, "กำลังส่ง…" shown |
| 3 | First send times out, then "ลองส่งอีกครั้ง" · `ITEM_UNAVAILABLE` then line removed | second request has the **same** key, edits locked in between · next send after the removal has a **new** key |
| 4 | `409 ITEM_UNAVAILABLE` (`sold_out` + `out_of_stock`) · (`out_of_window` only) | both lines void "หมดแล้ว — ลบออกเพื่อส่งต่อ", cart·5 Alert, send disabled until removed · cart·9 body "โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน" |
| 5 | `409 INVALID_STATE_TRANSITION` · `403` | cart·7 + "กลับไปคิวออเดอร์" (tap → cart cleared, orders tab) · cart·11, cart kept, permissions refetched once; send disabled in both |
| 6 | Charge item opened | add disabled + "ค่าบริการต้องระบุชื่อลูกค้า" until a name is picked; cart line chip "ค่าบริการ"; sends `orderedByName` |
| 7 | Header back with items · "ทิ้งตะกร้า" | queue, no dialog; reopening T3 shows the same lines · dialog; "อยู่ต่อ" keeps; confirm → T3 cart empty, queue |
| 8 | Real device + gates | §7 run proof; gates pass; mocks mode can return each error |
| 9 | Staff with / without `orders:create` / permissions loading | "+ ออเดอร์" shown / hidden / hidden |
| 10 | `400 VALIDATION_ERROR` "ไม่พบรายการ" | Alert with that message, no "ลองส่งอีกครั้ง"; cart kept and editable |

## 4. Code map
| File | Owns |
|---|---|
| `src/lib/api/client.ts` | edit — `ApiError.data` |
| `src/lib/api/orders.ts` | new — `placeOrder(visitId, body, key)` with 15 s timeout (BRIEF-060 not on `main`) |
| `src/mocks/orders.ts` · `src/mocks/permissions.ts` | new — place-order mock with switchable errors · edit — default + `orders:create` |
| `src/lib/order/cart.ts` · `cart-store.tsx` | edit — key, lock, void, closed / forbidden state, `sendFailure`, `markUnavailable`, `reset` |
| `src/lib/order/item-draft.ts` · `src/lib/order/menu-list.ts` | edit — charge name required · charge orderable |
| `src/lib/realtime/queue-filter-request.ts` | new — `requestQueueFilter` / consume-once store (pattern `new-orders.ts`) |
| `src/hooks/usePlaceOrder.ts` · `src/hooks/useOrderEntry.ts` | new — ref guard, key, success / failure · edit — wiring |
| `src/hooks/useQueueFilter.ts` · `src/hooks/useStaffRealtime.ts` | edit — consume filter request · own-order Toast skip |
| `src/components/order-entry/{CartSheet,CartLineRow,ItemSheet,NamePicker,MenuRow}.tsx` | edit — split `ItemSheet` / `CartSheet` into sibling files when a file passes the `mobile.md` limits (150 lines, 3 `useState`) |
| `src/components/order-entry/{DiscardCartDialog,OrderFabGate}.tsx` | new |
| `src/app/order/[visitId].tsx` · `src/app/(tabs)/orders.tsx` | edit — success / closed navigation · three gate mounts |
| `app/mobile/jest.setup.js` | edit **before the lock** — `randomUUID` in the global `expo-crypto` mock (§11 step 0a) |
| `src/__tests__/app/order-menu.test.tsx` | edit — §9 unlock U1 only |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` · `ui.md` | Flow 1, 4–5 · R3, R4, R6, R7 · `ui.md` §4 / §6 | what this slice delivers, current leave rule |
| `docs/design/CD-14-handoff.md` rev 5 + snapshot `docs/design/source/CD-14/project/Cart.dc.html` | §4 "Send order" · §6 copy · cart·1–11 | send, failures, copy |
| `docs/briefs/BRIEF-074-mobile-order-menu-cart.md` · `docs/handoffs/BRIEF-074.md` | §9 B1, B5 · lines 38, 64, 71 | FAB gate, cart store, props-only sheets, locked names |
| `app/packages/contracts/src/schemas/orders.ts` · `events/order.ts` | 102-134 · 144-160 · 191-196 · whole | Order, request, unavailable lines, event |
| `app/backend/src/common/idempotency/idempotency-key.ts` · `modules/venue/application/visit.service.ts` | 4-9 · 75-80 | key rule · closed / missing visit |
| `app/mobile/src/lib/realtime/new-orders.ts` · `hooks/useStaffRealtime.ts` · `hooks/useQueueFilter.ts` · `components/order/QueueFilterChips.tsx` | whole files | Toast, highlight, filter ids |
| `app/mobile/src/lib/order/{cart,cart-store,menu-list}.ts(x)` · `hooks/useMyPermissions.ts` · `mocks/permissions.ts` · `jest.setup.js` 67-92 | whole files | what is extended |
| `app/frontend/src/lib/order/cart.ts` | 60-70 · 123-140 | web `editsLocked` / `sendFailure` (read, don't copy) |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint
pnpm --filter @bar/mobile typecheck
pnpm --filter @bar/mobile test
pnpm --filter @bar/mobile export:check
```
Acceptance set = §6, written red at Step 0 and locked in `test(BRIEF-075): acceptance (red)` (074 §9 B2).

## 6. Acceptance test plan  *(e2e — component / unit acceptance set)*
API module mocked; fixtures from `src/mocks/*` (schema-checked); 201 `Order` fixture carries `tickets[0].seat.label`, `orderNumber`, `total`, `createdBy`; T3 visit id `aa000000-0000-4000-8000-000000000003`; the โอลด์แฟชั่น cart line includes its required ice option. **New test files only** — 074's locked `cart.test.ts` / `ItemSheet.test.tsx` are not edited.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | T3 cart; `placeOrder` → 201 | press "ส่งออเดอร์" | one call; body parses; key UUID; navigate to the orders tab; filter request `pending`; Toast "ส่งออเดอร์ T3 แล้ว · 3 รายการ"; T3 cart empty; queue + visit tickets invalidated | `src/__tests__/app/order-send.test.tsx` |
| 1 | session id `staff-me`; real-mode transport stub (059 pattern) | emit `order.created` with `createdBy.staffId` `staff-me` · `staff-a` · `null` | no Toast · Toast · Toast; highlight marked in all three | `src/__tests__/app/own-order-toast.test.tsx` |
| 2 | `placeOrder` unresolved | press send 3× in one tick · tap the stepper | 1 call; "กำลังส่ง…"; quantity unchanged | `src/__tests__/hooks/usePlaceOrder.test.tsx` |
| 3 | cart, key null | send (timeout) · tap stepper · "ลองส่งอีกครั้ง" | key set on send; stepper ignored; retry carries the same key | `src/__tests__/lib/order/cart-send.test.ts` · `order-send.test.tsx` |
| 3 | 409 `ITEM_UNAVAILABLE` then removal | send · remove void line · send | second key ≠ first | `src/__tests__/lib/order/cart-send.test.ts` |
| 4 | details `sold_out` + `out_of_stock` · `out_of_window` only | send | two void lines with "หมดแล้ว — ลบออกเพื่อส่งต่อ", cart·5 title with "2 รายการ", send disabled → enabled after removing both · cart·9 body "โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน" | `order-send.test.tsx` |
| 5 | 409 `INVALID_STATE_TRANSITION` · 403 | send · tap "กลับไปคิวออเดอร์" | cart·7 copy, send disabled, cart empty, orders tab · cart·11 copy, cart kept, `getMyPermissions` called once from the failure, send disabled | `order-send.test.tsx` |
| 6 | charge item "ค่าเปิดขวด" | open · (no name) · pick "เอ" · add | add disabled + "ค่าบริการต้องระบุชื่อลูกค้า" · chip title "คิดกับใคร?" · line chip "ค่าบริการ", `orderedByName: 'เอ'` | `src/__tests__/components/order-entry/ItemSheet-charge.test.tsx` |
| 6 | menu with the charge item | tap its row | item sheet opens | `src/__tests__/app/order-menu.test.tsx` (U1 edit) |
| 7 | T3 cart 2 lines | header back · reopen `order/{T3}` · "ทิ้งตะกร้า" → "อยู่ต่อ" · → confirm | no dialog · same 2 lines · kept · empty + orders tab | `src/__tests__/app/order-leave.test.tsx` |
| 9 | `useMyPermissions` with / without / loading | render `OrderFabGate` | shown · hidden · hidden | `src/__tests__/components/order-entry/OrderFabGate.test.tsx` |
| 10 | 400 `VALIDATION_ERROR` "ไม่พบรายการ" | send | Alert "ไม่พบรายการ", no "ลองส่งอีกครั้ง", stepper works | `order-send.test.tsx` |

## 7. Run proof
```text
Android dev build over the tunnel; staff account with orders:create; open visit on T3.
1. Phone sends a T3 order → POS orders board shows it within ~2 s.
2. Replay the same request with curl (same body + Idempotency-Key, staff token) → same order id; POS still shows one order.
3. Airplane mode during a send → cart locked, "ลองส่งอีกครั้ง" after reconnect → one order.
4. Mark an item sold out on the POS, send it from the phone → void line + cart·5.
Gates pass; mocks mode returns each error.
```
Screenshots dark + light (`mobile.md`), one per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 cart·3–11 + leave copy (now the discard dialog, C2); void tone tokens `global.css:52-55`. Sheets are 074's `BottomSheet` (DR-061) with props-only content.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - **U1** `app/mobile/src/__tests__/app/order-menu.test.tsx:129-141` (BRIEF-074 lock): the charge row moves from the "opens nothing" list to a positive case (charge items are orderable, C1). Metee approves the exact diff (DR-064) → commit with `Approved-by: Metee (e2e-change)`; the audit checks it.
- **Pre-decided:**
  - **C1** Charge-item name asked inside the item sheet. Source: Field, in session, 2026-12-11.
  - **C2** Header back keeps the cart, no dialog; discard only from "ทิ้งตะกร้า" with the CD-14 leave copy. Source: Field, in session, 2026-12-11.
  - **C3** FAB `orders:create` gate built here (074 B1). Source: Field, in session, 2026-12-09.
  - **C4** Acceptance set = §6, red at Step 0, locked; import-error red accepted for modules that do not exist yet (as 074). Source: Field, in session, 2026-12-09 / 2026-12-12.
  - **C5** Cart edits locked while sending and after an ambiguous failure until retry succeeds or discard; new key only after a fixed non-ambiguous failure. Source: Field, in session, 2026-12-13.
  - **C6** Copy: `out_of_stock` = `sold_out` copy "หมดแล้ว — ลบออกเพื่อส่งต่อ"; promo-ended body without an end time "โปรนี้หมดเวลาแล้ว — ลบออก หรือสั่งเมนูปกติแทน"; unknown 4xx → server message, no retry. Source: Field, in session, 2026-12-13.
  - **C7** Leaving mid-send: success clears cart + key in the store regardless; navigation and Toast only if the route is still mounted. Source: Field, in session, 2026-12-13 (Rev 5 Ready).
  - No new package. `jest.setup.js` `randomUUID` mock lands in a setup commit **before** the lock.

## 10. Dry Run — walk the build steps
Walked by a fresh subagent (only the brief + `main` @ `bd755201`), 2026-12-13; risk items (BR-10, concurrency/tx) walked in the same pass against `audit.md` §3. Executor scan `methee-scan-BRIEF-075` (on Rev 3) cross-checked: its Rev 3 items are closed in Rev 4–5.
| Step | Touches | Needs → exists? | Gap → resolved by |
|---|---|---|---|
| 0 | `jest.setup.js:67-92`; new test files | `expo-crypto ~57.0.4` in `package.json`; mock lacks `randomUUID` | setup commit before lock (§9) · new files only (074 locks) · U1 unlock |
| 1 | `client.ts:5-15, 140-143` | envelope `data` (`http-exception.filter.ts:58`) | additive 4th arg |
| 2 | `cart.ts:26-37, 61-101`; `cart-store.tsx:15-61` | `StoreAction {visitId, action}` | key lifecycle (pure reducer), edit lock (C5), void excluded from `toPlaceOrderItem`, closed / forbidden in state |
| 3 | new `lib/api/orders.ts`, `mocks/orders.ts`; `mocks/permissions.ts:3` | `OrderSchema` `orders.ts:125-134`; no `orders:create` in mock default | 15 s per-request timeout · mock default + `orders:create` |
| 4 | new `usePlaceOrder.ts`; `useOrderEntry.ts` | `useMutation` pattern `useTicketAction.ts` | ref guard · unmount (C7) · 403 re-enable rule |
| 5 | `CartSheet`, `CartLineRow`, `ItemSheet` (141/150 lines), `NamePicker`, `MenuRow`, `menu-list.ts:42` | sheets are props-only (handoff :71) | charge rule · split for limits · copy (C6, CD-14 §6) |
| 6 | `orders.tsx:31,50,74`; `useQueueFilter.ts:7`; `useStaffRealtime.ts:49-58` | `createdBy` on the event (`events/order.ts:10`), `getSession()?.id` | three gate mounts · consume-once filter store · race-free own-order rule · invalidate queue after 201 |
| 7 | run proof | `EXPO_PUBLIC_API_URL`, `orders:create` in seed | curl replay proves idempotency |

**Builder's choice**
| Item | Bound |
|---|---|
| Mock error switch | inside `src/mocks/`, dev only |
| Navigate-to-orders method (Expo Router 57) | explicit navigate / dismissTo; name it in the Step 0 locked-names list |
| Component splits for `mobile.md` limits | inside `components/order-entry/`, no behaviour change |
| "ทิ้งตะกร้า" placement | cart sheet footer, below the total; HeroUI Button danger |

Whole-brief checks: A gates `app/mobile/package.json:53-56` (one command per line) — pass · B depends-on merged; 076 / 095 edit `[visitId].tsx` after this — pass · C CD-14 snapshot present — pass · D run proof feasible on emulator + POS — pass · E Read list rows checked 2026-12-13 — pass.

Reviewed: subagent · standard · BR gaps 25 found · 25 closed (C5–C7, U1, code answers, Builder's choice) · 2026-12-13

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0a | Setup commit: `randomUUID` in the `expo-crypto` mock (`jest.setup.js`) | tests still green | — |
| 0 | Write §6 tests (new files + the U1 diff), run red, commit `test(BRIEF-075): acceptance (red)` | red + locked; U1 with `Approved-by: Metee (e2e-change)` | — |
| 1 | `client.ts` `ApiError.data` | unit green | 4 |
| 2 | `cart.ts` + `cart-store.tsx`: key, lock, void, closed / forbidden, `markUnavailable`, `reset` | unit green | 2–5 |
| 3 | `lib/api/orders.ts` + `mocks/orders.ts` + mock permissions | unit green | 8, 9 |
| 4 | `usePlaceOrder` + `useOrderEntry` wiring | hook green | 1–5, 10 |
| 5 | Cart sheet (send, alerts, void, discard dialog), item sheet charge rule, `menu-list` / `MenuRow` | component green | 4–7, 10 |
| 6 | `OrderFabGate` ×3, filter store + `useQueueFilter`, own-order skip in `useStaffRealtime`, navigation | component green | 1, 5, 9 |
| 7 | Run proof (§7) | all gates green | all |

## Open questions (Metee decides on this brief — DR-064; Field items: backend / contracts / schema / FRD scope)
- none — Q1, Q-lock, Q-leave resolved (Rev 4); C5–C6 decided 2026-12-13.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/`; feature-folder question resolved. |
| 4 | 2026-12-11 | Field decisions C1–C4; header aligned to 074 Rev 4; `markUnavailable` for BRIEF-095. |
| 4 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 5 | 2026-12-13 | Dry Run (fresh subagent) on `main` with 074 merged: 25 gaps closed — C5 edit lock after ambiguous failures (Field), C6 copy (Field), C7 leave mid-send, U1 unlock of 074's charge-row test, race-free own-order Toast via `createdBy.staffId`, key lifecycle with a pure reducer, 15 s send timeout, consume-once filter store, queue invalidation after 201, three FAB mounts, charge orderable in `menu-list` / `MenuRow`, `randomUUID` mock before the lock, new test files only, curl replay in the run proof, AC 10, code map + Read list updated, depends-on all merged. |
| 5 | 2026-12-13 | **Ready** — Field, in session ("ready"), 2026-12-13; C7 and U1 approved with it. |
| 5 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
| 5 | 2026-12-13 | Seeded on the brief branch from main c34ec4a (brief reached main before the worktree existed) — no scope or AC change. |
