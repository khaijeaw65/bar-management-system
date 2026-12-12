# BRIEF-114 — Staff put an out-of-stock menu back on sale from the POS ("ยังมีของ"), one claim per bottle; guests see "หมดชั่วคราว" (stock slice ⑨ + DR-056)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [design](../features/stock/design.md) *Slices* ⑨ · [ui](../features/stock/ui.md) **G2** block (R1–R15, matrix, action table, strings) · [DR-056](../decisions/DR-056-stock-claim-per-ingredient.md) *Decision* A |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-090 (override create, derived out-of-stock), BRIEF-106 / 108 (claims list) — merged · G2 approved + snapshot `design-source/G2/` (`origin/main` `cbe3d35`) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (G2 rev 1, approved 2026-12-12, snapshot `docs/features/stock/design-source/G2/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | **concurrency/tx** (hard — the claim create path and its locks) · **owner-accepted oversize** — 2 surfaces (backend DR-056 + web POS / guest QR) (Field, in session, 2026-12-12: "One brief") |

## 1. Goal
Friday 23:00. A guest wants an โอลด์แฟชั่น, but the POS shows **หมด** because the system counts Bulleit at 0, while a new bottle sits on the back shelf. ต้น taps **ยังมีของ** on the tile, optionally types "1 ขวด", and taps **เปิดขายต่อ**. Every menu that uses Bulleit is back on sale, still inside the same order. A send that failed because an item ran out can be rescued the same way, from the cart line.

Guests never get the button. A stock-blocked item shows **หมดชั่วคราว**, so they can tell it apart from a manual **หมด**.

Behind it (DR-056): a claim belongs to the ingredient, so one bottle is one claim and the loss report never counts it twice.

## 2. Scope
**In:**
- **Backend (DR-056 A):**
  - claim reads and create work per ingredient (P-1);
  - events go to every freed menu (P-2);
  - locked BRIEF-090 e2e edits (P-3);
  - `design.md` lines (P-4).
- **Web POS** `/pos/tables/[visitId]/order` (CD-04 G2):
  - tile, item-sheet variant row and cart void line get **ยังมีของ**;
  - the 420 modal with its states and errors (P-5 … P-8).
- **Web guest QR** `/customer/menu`, `/customer/cart` (CD-06 G2): copy only (P-9).

**Out:**
- staff-app (Expo) CD-14 entry points (go with the CD-28 stock brief);
- guest variant-level หมดชั่วคราว (needs a contract change — ui.md G2 R13);
- the CD-28 action-table text (its own session);
- manual 86 / un-86;
- override check / history (BRIEF-108).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Menu X = ช้างดราฟต์ and Y = เนโกรนี both use Jameson, both blocked; staff `POST /inventory/overrides {menuItemId: X, claimedQty: "700"}` | 200 with one uncleared row (Jameson, `menu_item_id` X); `GET /menu/items/:Y` → `availableNow true`, no `blockedBy`; an order of Y → 201; `menu.availability_changed` for **both** X and Y (P-1, P-2) |
| 2 | Then `POST … {menuItemId: Y, claimedQty: "700"}` | 200, `overrides` = X's row (Y's qty is not stored — G2 R9); still **one** uncleared Jameson row; no event; a count of Jameson at 0 settles **one** claim: `unmetQty "655.000"` = min(700, max(0, S − O + C − N)) with S = −45 (frozen at submit, after AC 1's order), O = 0 (stock at the claim), C = 700, N = 0 (BRIEF-096 P-5) — two claims would have counted 1,310 |
| 3 | X and Y overridden at the same time (two requests in parallel) | both 200 with equal `overrides`; exactly one uncleared Jameson row (P-1 lock) |
| 4 | POS, staff with `menu:toggle_availability` · without it · disconnected · a manual `sold_out` item next to a stock-blocked one | tile **หมด** + **ยังมีของ** · plain **หมด**, no button · button disabled · manual tile has no button (G2 R1, R6; CD-04 `g2 · menu` ·1–3) |
| 5 | ยังมีของ on a one-blocker item with a container · no container · two blockers | modal per P-6: stepper + the optional qty field (G2 *Strings* label) in containers · base-unit typing · names, no field (`g2 · ยังมีของ` ·1–4) |
| 6 | Type 1 → เปิดขายต่อ · empty qty · pending | one POST `{ menuItemId, claimedQty: "700" }` · a body without the `claimedQty` key; button spinner, modal locked (·5); success → menu refetched first, Toast "เปิดขาย {menu} แล้ว — …", tile back on sale, cart unchanged (`journey-g2` E1–E3) |
| 7 | 200 but already back on sale (`overrides` empty, item available) · 200 but now closed (item not available) | info Toast "{menu} ขายได้แล้ว" · info Toast "{menu} ถูกปิดขายแล้ว", tile shows its current state (G2 R8; `g2 · menu` ·6, errors ·6) |
| 8 | Network failure · qty 0 / "abc" · 400 with one blocker · 400 (second blocker) · 403 · disconnected while open · 404 | Toast error, modal stays, qty kept (errors ·1) · field error, no request (·2) · the server message under the field · refetch → 2+ mode + Alert (·3) · error inside the modal (·4) · button disabled + Alert (·5) · close, Toast "ไม่พบเมนูนี้แล้ว", refetch (not drawn — Toast only); copy per P-6 |
| 9 | Item sheet of an available item with one blocked variant | that variant's radio disabled with หมด + ยังมีของ; the default selection skips it; modal stacks over the sheet; success → back to the sheet (rendered from the refetched item) with the variant selectable (`g2 · menu` ·4) |
| 10 | Send fails 409 `ITEM_UNAVAILABLE` `out_of_stock` on two lines of the same item (โมฮิโต้ ปกติ + ใหญ่) · ยังมีของ on one line → success · send again | the void layout of the board (P-8); send disabled · both lines un-voided after the refetch, send enabled · the resend succeeds (`g2 · void line` ·1–3) |
| 11 | Guest: item `out_of_stock` · item manual `sold_out` · cart send 409 `out_of_stock` | card **หมดชั่วคราว** in the price slot, no price, not tappable · card **หมด** (unchanged) · line "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ" (CD-06 `menu` ·12, `cart` ·9) |
| 12 | Full backend and frontend suites | green, with the P-3 edits |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-availability.sql.ts` (`FIND_BLOCKED_INGREDIENTS_SQL :5-28`, AND at `:24`; `FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL :31-40`) · `stock-availability.typeorm-repository.ts` (`findOpenOverridesForMenuItem :58-64`) · `domain/ports/stock-availability.repository.port.ts :40` | P-1 reads |
| `app/backend/src/modules/inventory/application/stock-availability.service.ts` (`createOverride :85-90`, callers of the read at `:87` and `:182`, `newBlockingItems :149`) (+ spec) | P-1 create |
| Port fakes, rename only: `inventory/application/stock-deduction.service.spec.ts:44`, `stock-receive.service.spec.ts:90`, `purchasing/application/receipt-admin.service.spec.ts:142`, `receipt-canceller.service.spec.ts:185`, `receipt-recorder.service.spec.ts:316`, `receipt.service.spec.ts:190` | typecheck after the P-1 rename |
| `app/backend/src/modules/order/application/stock-override.service.ts` (`announceIfInserted :55-71`, `publishItems` call `:61`) · `stock-events.publisher.ts` (`publishByInventoryItems :49-55`) (+ specs) · `order/infrastructure/http/stock-overrides.controller.ts:28-30` (description) · `docs/api/openapi.json` (regenerate) | P-2 |
| `app/backend/test/stock-override.e2e-spec.ts` · `test/stock-open.e2e-spec.ts` (P-3) · new `app/backend/test/stock-claim-per-ingredient.e2e-spec.ts` | AC 1–3 |
| `docs/features/stock/design.md` (`:95`, `:100`, ⑨ row `:186`) | P-4 |
| `app/frontend/src/lib/order/cart.ts` (+ test) | P-7 `revive` action |
| `app/frontend/src/lib/stock/claim.ts` (new, + test) — reuses `typedToBase` (`lib/stock/units.ts:6`), `UNIT_WORDS` (`lib/stock/quantity.ts:5`) | P-6 qty → base units |
| `app/frontend/src/lib/api/inventory.ts` | `createStockOverride` |
| `app/frontend/src/lib/socket/socket.ts` (mock handle `:44-52`) | P-10 socket status in mock mode |
| `app/frontend/src/app/pos/tables/[visitId]/order/` — `catalog.ts`; `_components/` `MenuTile.tsx`, `MenuResults.tsx`, `MenuPanel.tsx`, `OrderColumns.tsx`, `ItemSheet.tsx`, `CartLine.tsx`, `CartPanel.tsx`, `OrderScreen.tsx`, new `StockClaimModal*`; new `_hooks/useStockClaim.ts`; `lib/order/item-draft.ts` (default variant skips blocked) | P-5 … P-8 |
| `app/frontend/src/app/customer/_lib/menu.ts` · `customer/menu/_components/MenuCard.tsx` · `customer/cart/_components/CartLineRow.tsx` | P-9 |
| `app/frontend/src/mocks/handlers.ts` · `mocks/inventory.ts` (`StockControl`) · `mocks/menu.ts` (menu setter) · `mocks/permissions.ts` (one role) · `mocks/customer.ts` (+ tests) | P-10 |
| `app/frontend/e2e/order-entry-stock.spec.ts` · `e2e/customer-stock.spec.ts` (new) | AC 4–11 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/ui.md` | **G2** block — Rules R1–R15, Screen × State matrix (CD-04 and CD-06 columns), Action table, Strings, Boards | the behaviour and copy |
| `docs/features/stock/design-source/G2/` | `CD-04/project/` `JourneyG2`, `G2Menu`, `G2Sheet`, `G2Errors`, `G2Void`, `StockSheet` (modal 420 — exact copy in `renderVals()`), `Order` (`menu=stock…`, `cart=stockVoid|stockFixed`) · `CD-06/project/` `Menu` ·12, `Cart` ·9 | what to build |
| `docs/decisions/DR-056-stock-claim-per-ingredient.md` | Option A *Under the hood*, *Locks* | the backend change |
| `docs/briefs/BRIEF-090-stock-availability-override.md` | §6 rows 9, 12–17 · §9 P-1, P-4, P-5, P-9, P-10, P-11 | lock order, events, module graph |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | the hard flag |
| `docs/briefs/BRIEF-096-stock-count.md` | §9 P-5 (claim at count) | AC 2 arithmetic |
| `docs/rules/frontend.md` · `backend.md` | FE-06, FE-20 … FE-23, FE-30 … FE-33 · NEST-44, NEST-45, NEST-55, NEST-71, NEST-94 | limits |
| `docs/lessons.md` | L-002, L-003 | shared rules; fixtures that really run |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Backend e2e on its own test DB (`PGDATABASE_TEST=bar_test_brief114`) when another worktree runs e2e; keep the default Redis. A red file this branch does not touch is re-run alone and recorded; CI on S is the clean full run.

## 6. Acceptance test plan  *(e2e)*
Step 0: write these and the P-3 edits, run red, commit as `test(BRIEF-114): acceptance (red)` + `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003).

**Backend** `test/stock-claim-per-ingredient.e2e-spec.ts`, set up as `test/stock-override.e2e-spec.ts:56-111` (Owner, Manager, Staff; `seedVenue`, `seedMenu`; `JAMESON` item, opening 45; X = `ช้างดราฟต์` ปกติ and Y = `เนโกรนี` ปกติ (plain, no required group) each with recipe [Jameson 45]; `openSeatVisit`, `placeOrder`, `connectStaffSocket` copied — they are closures there; the count helpers `COUNTS`, `putCount`, `submit`, `confirm` copied from `test/stock-count.e2e-spec.ts:56, :624-638`). One order of X takes Jameson from 45 to 0 (both blocked). Helper `unclearedClaims(itemId)` = SQL count of `stock_override` with that `inventory_item_id` and `cleared_at IS NULL` (the existing `overrideRows` filters by menu item). The overrides GET uses the Manager token (`inventory:manage`).

| AC | Given | When | Then |
|---|---|---|---|
| 1 | both blocked; socket listening | override X with `claimedQty "700"` | 200; `unclearedClaims(jameson)` = 1 (`menu_item_id` X); `GET /api/menu/items/<Y>` → Y ปกติ has no `blockedBy`, item `availableNow true`; place Y ปกติ × 1 → 201 (Jameson −45); events contain both item ids with `isAvailable true` |
| 2 | after AC 1 | override Y `"700"` | 200, `overrides[0].id` = X's row; `unclearedClaims(jameson)` = 1; no new event within 250 ms; count Jameson 0 → submit → confirm → `GET /api/inventory/overrides?status=unmet` (Manager) has **one** Jameson row, `unmetQty "655.000"` |
| 3 | both blocked (fresh fixture) | X and Y in parallel (`Promise.all`) | both 200; `res[0].overrides` equals `res[1].overrides`; `unclearedClaims(jameson)` = 1 |

**Web** (Playwright on MSW mocks; POS at 1024×768 unless stated, guest at 390×844; role via `sessionStorage` `pos-mock-role`; writes and controls through `window.__posMock` / `window.__customerMock`; screenshots with `reducedMotion: "reduce"`, taken after the state settles — a Toast fully inside the viewport). Mock data per P-10. Every POS spec first pins the staff socket connected (`__staffSocket.status(true)`, P-10) — with MSW there is no socket server, so it would otherwise read disconnected.

| AC | Given | When | Then |
|---|---|---|---|
| 4 | `stockMode: single`; staff · the P-10 role without `menu:toggle_availability` · `status(false)` | order screen | สิงห์ tile "หมด" + button "ยังมีของ — สิงห์" · no button · button disabled; วิสกี้ซาวร์ (sold_out) has no button |
| 5 | `single` · `noContainer` · `multi` | open the modal | texts per P-6 (line, field label + suffix, note); `multi`: both names, no field |
| 6 | `single` (+ `overrideDelay`) · `noContainer` | + once → เปิดขายต่อ · leave qty empty → เปิดขายต่อ | write log `{ menuItemId: <สิงห์>, claimedQty: "700" }`; pending state; Toast; tile on sale; cart lines unchanged · body has no `claimedQty` key |
| 7 | `overrideResult: alreadyOpen` · `closed` | เปิดขายต่อ | info Toast texts; tile states |
| 8 | `overrideFail: network` · qty "0" · `badQty` · `secondBlocker` · `forbidden` · `status(false)` with the modal open · `missing` | เปิดขายต่อ | per AC 8 |
| 9 | `stockMode: partial` | open โมฮิโต้ | ใหญ่ row หมด + ยังมีของ; success → ใหญ่ selectable |
| 10 | โมฮิโต้ ปกติ and ใหญ่ added through the sheet, each with note "หมดสต็อกทดสอบ" | send → ยังมีของ on a line → เปิดขายต่อ → send | void layout; send disabled · both lines back, send enabled · resend → success (order sent Toast as today) |
| 11 | guest `stockOut: true` (ช้างดราฟต์) · วิสกี้ซาวร์ (sold_out) · ยำหมูยอ with note "หมดสต็อกทดสอบ" | `/customer/menu` · `/customer/cart` send | "หมดชั่วคราว" card, no price, not tappable · "หมด" · line text |
| 12 | — | full suites | green |

All cases fail red before the build (shared claims, no button, guest copy).

## 7. Run proof  *(runproof)*
As BRIEF-108 §7: throwaway DB `bar_proof_114`, `migration:run`, `seed:venue`, `seed:menu`, API `start:dev` with demo login, health polled, web `pnpm dev` against the API (mocks off).

Through the API:
1. Owner adds "Gin" (A, ml, ขวด 700, opening 0, `auto86Enabled: true`).
2. Recipes: เนโกรนี ปกติ = Gin 30 and ไฮบอลมะนาวโซดา ปกติ = Gin 45 (both seeded, plain).

In the browser (staff demo login):
1. Open a T1 order → both tiles **หมด** + ยังมีของ.
2. ยังมีของ on เนโกรนี → 1 ขวด → เปิดขายต่อ.
3. **Both** tiles are back on sale.
4. Send one ไฮบอลมะนาวโซดา.
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/o 'localhost:3011/api/inventory/overrides?status=open' | jq '[.data.items[] | select(.itemName=="Gin")] | length, .[0].claimedQty'
curl -s -b /tmp/o 'localhost:3011/api/inventory/items?q=gin' | jq -r '.data[0].quantityOnHand'
```
Expected: `1` open Gin claim, `"700.000"`; on-hand `-45.000`. Screenshots: tiles before, modal, both tiles after.

## 8. UI  *(ui)*
`screens` — G2 rev 1 CD-04 `journey-g2`, `g2 · menu` ·1–6, `g2 · ยังมีของ` ·1–5, `g2 · ยังมีของ · errors` ·1–6, `g2 · void line` ·1–3; CD-06 `menu` ·12, `cart` ·9.
- HeroUI v3 + DS tokens. **Copy: the board wins** — ui.md G2 *Strings* is marked "draft; final copy in the canvases". Read every string from `design-source/G2/CD-04/project/StockSheet.dc.html` `renderVals()`, `G2Errors`, `G2Void`, `Order.dc.html` (`cart=stockVoid|stockFixed`) and CD-06 `Screen.dc.html`. That covers the field error, the hint "≈ … (1 {container} = …)", the 2+ helper line, the 403 body, the offline Alert, ยกเลิก, stepper aria labels, Toast title + description, the variant-row helper, and the void-line chip, badge, line and banner.
- The POS modal = `StockSheet` 420 centred (CD-04 charge-modal pattern), not a drawer.
- Accessibility per G2 R15:
  - ยังมีของ is its own focusable button, a **sibling** of the tile button (no button inside a button);
  - the tile keeps its `aria-label` "{name} หมด";
  - focus goes into the modal on open and back to the trigger on close; after a success the trigger is gone, so focus goes to the tile (now enabled) · the variant radio · the send button (void line).
- Radios, if any, are native inside their labels (BRIEF-106 handoff).
- The 1024 board is the size drawn; no 390 POS work.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - locked e2e: the exact P-3 edits only, in the lock commit with `Approved-by: Field (e2e-change)`;
  - `docs/features/stock/design.md`: P-4 lines and the ⑨ status;
  - `docs/api/openapi.json` (regenerated for the P-2 description).

  Nothing else (DR-056 is committed in the seed with the brief).
- **Pre-decided:**
  - **P-1** Claims per ingredient (DR-056 A):
    - `FIND_BLOCKED_INGREDIENTS_SQL`: drop `AND so.menu_item_id = p.menu_item_id` (`:24`).
    - `FIND_OPEN_OVERRIDES_FOR_PAIRS_SQL`: join on `so.inventory_item_id = p.inventory_item_id` only and **select the input pair** — `SELECT DISTINCT p.inventory_item_id AS "inventoryItemId", p.menu_item_id AS "menuItemId"` — so `verifyNotBlocked` (`stock-deduction.service.ts:122-148`, keyed on the candidate pair) finds an open claim made from another menu. Unit row: an open claim on (J, X) unblocks candidate (J, Y).
    - `createOverride` locks the recipe's inventory rows first (unchanged, `lockRecipeItems`), then — a **separate statement after the lock** (READ COMMITTED sees the committed claim of a request that held the lock first) — reads the uncleared claims (`cleared_at IS NULL`, any status) **of those inventory items, any menu item**: new port method `findUnclearedOverridesForItems(itemIds)` replaces `findOpenOverridesForMenuItem` at both callers (`stock-availability.service.ts:87`, `:182`). It is distinct from the existing `findOpenOverridesOfItems` (settlement, `status = 'open'`).
    - It inserts only for depleted ingredients with none; `menu_item_id` = the tapped item.
    - Response `overrides` = the uncleared claims on that item's recipe ingredients (any menu item), ordered `inventoryItemId, createdAt`.
    - Guarantee: one uncleared claim per ingredient; a new claim after the stock was refilled and ran out again is a second claim (DR-056 reworded — Field, in session, 2026-12-12).
    - BRIEF-090 P-10 lock order (menu share-lock → inventory `FOR UPDATE`) unchanged.

    — Source: DR-056 Approved A (Field, in session, 2026-12-12).
  - **P-2** Events: when rows were inserted, after commit call `publishByInventoryItems(insertedItemIds)` (`stock-events.publisher.ts:49-55`, made public — it already catches and warns), which emits `menu.availability_changed` for every menu item whose recipe uses those ingredients, in its current state (BRIEF-090 row 9). This replaces `publishItems([menuItemId])` (`stock-override.service.ts:61`). A publish failure never changes the 200; unit row: the publisher rejects → `create` still resolves. Nothing inserted → no event (as today). The `stock.override` log line is unchanged. The controller description (`stock-overrides.controller.ts:28-30`) changes "for this menu item" to "for each auto-86-tracked ingredient of this menu item that has no uncleared claim (DR-056)"; regenerate `openapi.json`. Handoff *Callers affected* lists `blockedFor` → `listItems` / `getItem` / `setAvailability` / `getOrderable`, `verifyNotBlocked` → `place` / `placeAsGuest`, and the e2e files run (stock-override, stock-open, stock-count, stock-override-review, stock-loss-flags, purchasing-receipts, ticket-issue). — Source: DR-056 A step 4.
  - **P-3** Locked e2e edits (Field e2e-change — approved at Ready), `app/backend/test/stock-override.e2e-spec.ts`, nothing else:
    - `:279` title → `'AC-15: overriding item X also unblocks item Y when both use the same ingredient (DR-056)'`;
    - `:303` `expect(wFirst?.blockedBy?.[0]?.inventoryItemId).toBe(jamesonId);` → `expect(wFirst?.blockedBy).toBeUndefined();`;
    - AC-14a:
      - `:225` `await waitFor(() => availability.length >= 1, 'AC-14a first event');` → `await waitFor(() => availability.length >= 1, 'AC-14a first event'); await new Promise((resolve) => setTimeout(resolve, 250)); const afterFirst = availability.length;`;
      - `:236` `expect(availability).toHaveLength(1);` → `expect(availability).toHaveLength(afterFirst);`.

    (The first override now frees every menu using Jameson, so the count of first events is the number of such menus; the test keeps its meaning: the repeat emits nothing.)
    - `app/backend/test/stock-open.e2e-spec.ts` AC 8 (`:302-331`) — Field, in session, 2026-12-12 ("Singha gets own item"): singha gets its own ingredient. Add `const itemC = await createItem(item('Item C', { openingQty: '600' }));`, `putRecipe(singha.variantId, [{ inventoryItemId: itemC, quantity: '50' }])` instead of itemA (`:306`); move `override(singha.itemId)` (`:312`) into a third block mirroring itemA's — `open(itemC)` → `pour(singha.variantId, 12)` → `override(singha.itemId)` → `adjust(itemC, +100 'พบของ')` → `const openC = await open(itemC)` with `previous` `{ missing: '100.000', pct: '14.29' }`; the singha expectation (`:327-329`) keeps `unmet_qty '100.000'` with `resolved_by_id: openC.body.data.id`. Beer and leo lines unchanged. Exact diff shown to Field at the lock commit.
  - **P-4** `design.md`, as DR-056 *Locks*:
    - P2 *Override*: "one row per tracked ingredient at ≤ 0" → "one open row per tracked ingredient at ≤ 0 (any menu item — DR-056)";
    - P3, new bullet after *Stock-driven 86*: "A ยังมีของ claim belongs to the **ingredient**: an open claim (`cleared_at IS NULL`) on an inventory item unblocks every variant that uses it, and create inserts nothing for an ingredient that already has one; `stock_override.menu_item_id` records where it was claimed (DR-056).";
    - *Slices* ⑨ status `built — BRIEF-114` (last step).
  - **P-5** Who sees ยังมีของ (G2 R1, R2, R6):
    - `usePermissions().can("menu:toggle_availability")`;
    - tile: `item.unavailableReason === "out_of_stock"`;
    - variant row: `item.availableNow && variant.blockedBy?.length`;
    - void line: `line.unavailable === "out_of_stock"`.
    - Disabled while `disconnected` (the `MenuPanel` prop, passed down `OrderColumns` → `MenuPanel` → `MenuResults` → `MenuTile`).
    - Variant rows: a blocked variant's radio is disabled (it cannot be picked) and shows หมด + ยังมีของ; `item-draft.ts:23` default selection skips blocked variants.
    - Manual `sold_out` / `out_of_window` never show it.
  - **P-6** Modal 420 (G2 R3–R5, Strings):
    - Blockers = distinct `blockedBy[].inventoryItemId` across the item's variants.
    - One blocker:
      - line "ระบบนับ {name} = 0 {containerName | unit word}";
      - the optional qty field, label verbatim from ui.md G2 *Strings* ("field …"), with suffix: containers (stepper step 1 + typing) when `containerSize` is set, else base unit (typing only);
      - input rule: > 0, ≤ 2 decimals typed, else the board's field error (`StockSheet` `renderVals()`).
    - Two or more: "ระบบนับ {a}, {b} = 0", no field.
    - Note per R5 (with / without container).
    - Button "เปิดขายต่อ" (pending spinner, modal locked).
    - `claimedQty` = n × containerSize (or n) as a decimal string, half up to 3 dp, trimmed (`"24"`, `"700"`, `"350.5"`); omitted when empty.
    - Pure function in `lib/stock/claim.ts`, unit-tested, built on `typedToBase` / `UNIT_WORDS`.

    — Source: ui.md G2 · DR-048 A3 · `QuantityInputSchema` (`stock.ts:7-10`).
  - **P-7** Results (G2 R7–R10, R12):
    - The item sheet stores the item **id** and renders from the live `items` query (today it keeps a `MenuItem` snapshot, `OrderScreen.tsx:47, :64, :90`), so a refetch updates it.
    - After 200, refetch the menu (`["menu","items"]`) **first**, then:
      - `availableNow` and `overrides` non-empty → success Toast;
      - `availableNow` and empty → info "{menu} ขายได้แล้ว";
      - not available → info "{menu} ถูกปิดขายแล้ว".
    - Then dispatch `{ type: "revive", items }`: a new cart action that clears `unavailable` on every line whose `lineReason(line, items)` is null **and** whose variant has no `blockedBy` in the refetched items (`lineReason` does not read `blockedBy`).
    - 400 → refetch; if the item now has 2+ blockers, re-render in 2+ mode with the board's Alert, else the server message under the field.
    - Disconnected while open: button disabled + the board's offline Alert (errors ·5).
    - 403 → the board's 403 Alert in the modal (errors ·4).
    - 404 → close, Toast "ไม่พบเมนูนี้แล้ว", refetch.
    - Network / 5xx → the board's error Toast, modal stays, qty kept (errors ·1).
  - **P-8** Void line (Q-G2-1): for `out_of_stock` lines with the permission, the board's layout (`Order.dc.html:127-141, :257, :280` — chip หมด + Badge สต็อก + "ระบบนับ {ingredient} = 0" + [ยังมีของ] [ลบออก], banner body from the board); others keep today's text (`CartLine.tsx:12`). Send stays disabled while any void line remains (`usePlaceOrder.ts:31`, unchanged).
  - **P-9** Guest (G2 R13):
    - `customer/_lib/menu.ts:30`: `out_of_stock` → "หมดชั่วคราว" (manual `sold_out` keeps "หมด");
    - `MenuCard.tsx:16, :31` compare the label with the literal "หมด" — treat "หมดชั่วคราว" the same (status in the price slot, no note line, no price, not tappable);
    - `CartLineRow.tsx:13` `out_of_stock` → "หมดชั่วคราว — ลบออกเพื่อสั่งต่อ".
  - **P-10** Mocks. Default data is unchanged (existing specs' counts hold). Blockers use the existing stock ids (`mocks/inventory.ts:57-60`): Jameson (ขวด 700 ml), Gin (ขวด 700 ml), Syrup (ml, no container).
    - New `StockControl` kinds through the existing `__posMock.stock.control(...)` (`mocks/inventory.ts` union), writes read back with `__posMock.stock.writes()`:
      - `{ kind: "stockMode", mode }` — `single`: สิงห์ → `availableNow false`, `out_of_stock`, variant `blockedBy [Jameson]` · `noContainer`: blocker Syrup · `multi`: Jameson + Gin · `partial`: โมฮิโต้ stays available, variant ใหญ่ `blockedBy [Gin]` · `null`: reset. Menu state changes through a new setter in `mocks/menu.ts` (today `currentMenuItems` is read-only, `:47`).
      - `{ kind: "overrideFail", fail }` once: `network` · `badQty` (400, one blocker, message "จำนวนไม่ถูกต้อง") · `secondBlocker` (400, item switches to `multi`) · `forbidden` (403) · `missing` (404).
      - `{ kind: "overrideResult", result }` once: `alreadyOpen` (200 `overrides []`, item available) · `closed` (200 `[]`, item becomes `sold_out`).
      - `{ kind: "overrideDelay", ms }` for the pending frame.
    - `POST /inventory/overrides` handler: success frees the item (reason null, no `blockedBy`) and answers one row `{ id, inventoryItemId, systemQty: "0.000", claimedQty, createdAt }`; appends the write to the log.
    - POS send: lines with note "หมดสต็อกทดสอบ" → 409 `out_of_stock` for **those lines only**, and the item switches to blocked by Jameson on every variant; once the item is freed, the same lines send normally (no endless 409).
    - Socket: in mock mode the `__staffSocket` handle (`socket.ts:44-52`) gains `status(connected: boolean)`, which pins the reported status (later connect / connect_error events are ignored while pinned) and emits it.
    - Role: one new `MockRole` = `STAFF_CODES` plus `inventory:open_container`, minus `menu:toggle_availability` (`mocks/permissions.ts`; name = Builder's choice).
    - Guest `__customerMock` gains `stock({ stockOut })`: ช้างดราฟต์ (the first drink, `customer.ts:51`) → `out_of_stock`; a line with note "หมดสต็อกทดสอบ" → 409 `out_of_stock` for that line (as the `หมดทดสอบ` pattern, `customer.ts:276-281`).
    — Source: Cowork proposal, confirmed by Field at Ready (2026-12-12).

## 10. Dry Run — walk the build steps (before Ready)
Build steps (1 step = 1 commit):
0. Acceptance tests red + P-3 (lock).
1. Backend P-1 (repository port, SQL, service) + unit specs.
2. Backend P-2 events + specs; P-4 design.md P2/P3 lines.
3. `lib/stock/claim.ts`, cart `revive`, API wrapper, mocks P-10.
4. POS tile + modal + results (P-5 … P-7).
5. Item-sheet variant row + void line (P-5, P-8).
6. Guest copy (P-9).
7. Full suites; design.md ⑨ status; handoff.

| Step | Walked (fresh subagents: walk + BR-10 risk) | Closed |
|---|---|---|
| 0 | P-3 lines match byte-for-byte; `stock-open` AC 8 breaks (beer + singha share Item A); Y = โอลด์แฟชั่น needs an ice choice (400); AC 2 = 655 after AC 1's order; `overrideRows` filters by menu; overrides GET needs `inventory:manage`; AC 10 สิงห์ is quick-add, identical lines merge | P-3 stock-open edit (Field: "Singha gets own item"); Y = เนโกรนี; AC 2 arithmetic; `unclearedClaims` helper + Manager token; AC 10 = โมฮิโต้ ปกติ + ใหญ่ |
| 1 | `FIND_OPEN_OVERRIDES_FOR_PAIRS` selects `so.menu_item_id`, caller keys on the pair (`stock-deduction.service.ts:148`) — order for Y would 409; read callers `:87`, `:182`; 6 port fakes outside the map; name clash with `findOpenOverridesOfItems` | P-1 exact SQL + unit row; `findUnclearedOverridesForItems`; fakes in the code map |
| 1 (TX) | TX-1/2 pass — inventory row lock serializes two menus; READ COMMITTED read after the lock sees the first claim; no lock-order inversion (placement, 86, open, count, undo, L3 clear all lock menu → inventory → stock_override); TX-3/4/5 pass | P-1 "separate statement after the lock" |
| 2 | `emitAffectedMenuItems` has no try/catch; `publishByInventoryItems` does; controller description stale | P-2 public `publishByInventoryItems`, unit row, description + openapi |
| 3 | `__posMock.stock` is already an object; all mock roles hold the toggle; menu is read-only; no POST mock; blocker needs `inventoryItemId`; no pending control; the note-409 pattern would 409 forever | P-10 rewritten |
| 4 | with MSW the staff socket reads disconnected after connect_error (`socket.ts:55-58`); board copy differs from ui.md Strings | P-10 `status(connected)`; §8 "board wins" (Strings are a draft by their own header) |
| 5 | item sheet keeps a snapshot; revive via `lineReason` ignores `blockedBy`; blocked variant radio not disabled; default variant may be blocked | P-5, P-7 |
| 6 | `MenuCard.tsx:16, :31` compares with "หมด" | P-9 |
| 7 | จินโทนิค not seeded | §7 ไฮบอลมะนาวโซดา |

Facts corrected: one order of X takes Jameson 45 → 0 (not −45); AC 2 = 655.000; errors board ·5 = disconnected, 404 not drawn; code-map lines. Owner answers (Field, in session, 2026-12-12): stock-open AC 8 — singha gets its own item; DR-056 guarantee reworded to "one uncleared claim per ingredient". BR-4/5/7/9 OK.
Reviewed: subagent · general-purpose · walk + BR-10 · gaps 30 closed · 2026-12-12

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: DR-056 A ("approve DR-056 A"); one brief ("One brief"). |
| 2 | 2026-12-12 | Dry Run (walk + BR-10, 30 gaps) closed: P-1 exact pair SQL + uncleared read after the lock; P-2 catching publisher + openapi; P-3 adds stock-open AC 8 (Field); fixtures (Y = เนโกรนี, AC 2 = 655, โมฮิโต้ void lines); board copy wins; live item sheet; revive rule; mock controls, socket pin, no-toggle role; guest MenuCard; code map completed. |
| 3 | 2026-12-12 | Ready — Field, in session ("ready"). Approves the P-3 e2e-changes (BRIEF-090 AC-15 and AC-14a; BRIEF-094 `stock-open` AC 8 — exact diff shown at the lock) and the Cowork proposals (P-5 … P-10). |
