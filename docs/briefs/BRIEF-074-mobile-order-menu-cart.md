# BRIEF-074 — Staff app: take order ① — pick seat, menu, item sheet, cart (M6a)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork |
| **Decisions** | Field owns the Guard triggers · Metee decides in-design deviations on this brief (DR-057) and records them with `Approved-by: Metee (session)` |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design is `docs/design/CD-14-handoff.md` rev 5 (approved 2026-10-10); no contract change (see Open question Q1) · Backlog: none — DR-009 staff app "take order (3 taps/drink) S1" |
| **Status** | Ready · **Revision** 5 |
| **Depends on** | BRIEF-010, BRIEF-022 — merged · **merge order:** 074 merges only after BRIEF-059 (owner-accepted overlap on `src/app/(tabs)/orders.tsx`, §9 B4) · **Unblocks** BRIEF-075 (send + FAB permission gate) |
| **Sections on** | `e2e` `ui` `runproof` |
| **UI** | screens — CD-14 rev 5 (approved 2026-10-10, snapshot `docs/design/source/CD-14/`) |
| **Run with** | build: standard / high (UI `screens`) · audit: standard / medium (no hard flag) |
| **Flags** | new pattern (route-scoped cart reducer) — hard flags 0 |

## 1. Goal
A waiter at T3 taps "+ ออเดอร์", picks T3, finds the drink, picks its options, and sees a correct cart (lines, prices, total) — the first half of CD-14 J1 (E1–E6). Sending is BRIEF-075; this slice writes nothing to the server, so it is safe to try on the real bar data.

**Why split here:** the cart is pure client state with real prices — easy to test alone. Sending, retry keys and the 409 cases are a different kind of work (network + idempotency) and get their own brief.

## 2. Scope
### In
- **FAB "+ ออเดอร์"** on ออเดอร์ (CD-14 §7: primary lg, right 16, 92 above bottom) — shown to **every** signed-in staff member in this slice; hiding it without `orders:create` (CD-14 R7) moves to BRIEF-075, which runs after BRIEF-059 brings `useMyPermissions` (§9 B1). This slice writes nothing to the server.
- **Seat sheet** (CD-14 seat-sheet + J2·2 layout): BottomSheet "สั่งให้โต๊ะไหน?", `GET /tables`, sections เคาน์เตอร์ / โต๊ะ by `kind` + `sortOrder`, `SeatTile` compact 72 px, 3 per row. **Seated seat** (`currentVisit` not null) → `router.push` to `/order/{currentVisit.id}?seat={seat label}` (the header reads `seat` from the route params — no extra request). **Free seat** → locked tile "ให้ POS เปิด" + the seat-sheet·3 notice for **everyone** in this slice (opening a free seat = BRIEF-076). States: loading (seat-sheet·1) · error + ลองอีกครั้ง (seat-sheet·2).
- **Menu screen** `src/app/order/[visitId].tsx` (stack, no tab bar): header "สั่งออเดอร์ — {seat}" + back · SearchField "ค้นหาเมนู" · category chips (ทั้งหมด + `GET /menu/categories` order) · list rows (CD-14 §7: name 2-line clamp, price right): price = `basePrice`, or "เริ่มต้น ฿{basePrice}" when variant prices differ (`basePrice` = lowest variant price, `app/backend/src/modules/menu/application/menu-write.service.ts:206`); chip "มีตัวเลือก" when a variant has modifier groups; `availableNow=false` → muted row + chip "หมด" (`sold_out`) / "ยังไม่เปิดขาย" (`out_of_window`), not tappable. States: loaded · loading · error "โหลดเมนูไม่สำเร็จ" + ลองอีกครั้ง · no result "ไม่พบเมนูที่ค้นหา". Search = case-insensitive substring on `name`, client side.
- **Item sheet** (every item — no quick add, CD-14 §9): variants as RadioGroup "ตัวเลือก · ต้องเลือก 1" (only when > 1 variant; first available preselected) · each modifier group of the chosen variant as RadioGroup (`maxSelect = 1`) or a checkbox group built from HeroUI Native `Checkbox` (1.0.10 has no CheckboxGroup), label "ต้องเลือก n" / "ไม่บังคับ · สูงสุด n" where the minimum = `isRequired ? max(minSelect, 1) : minSelect` (same rule as `app/backend/src/modules/order/application/order-lines.ts:124`) · unavailable options disabled · name chips "สั่งโดย" (+ ชื่อใหม่, names live only in this cart) · TextField "หมายเหตุ (ไม่บังคับ)" · qty stepper 1–99 · primary "เพิ่มลงตะกร้า · ฿{line total}". Validation: group below its minimum → FieldError "กรุณาเลือก{group name}" on add (CD-14 §6, e.g. "กรุณาเลือกระดับน้ำแข็ง") · reaching `maxSelect` disables the rest + "เลือกได้สูงสุด n — เอาออกก่อนเพื่อเลือกอันอื่น".
- **Cart** (CD-14 cart·1 without the send button): sticky bar "ตะกร้า n รายการ · ฿total" + "ดูตะกร้า" (hidden while empty or keyboard open) → BottomSheet: lines newest-first (qty stepper, name · variant, modifiers, "สั่งโดย {name}", line price, ✕), total. Same item + same options + same name + same note → merged line (qty adds).
- **Cart lifetime (CD-14 R6 · requirements R7):** one cart **per visit**, kept in memory while the app runs — back to the queue and reopening the same seat shows the same cart; another seat has its own cart. Held by a `CartProvider` at the app root (`useReducer` keyed by `visitId`, no new package — §9 B5). Clearing after send and the "ทิ้งตะกร้า?" confirm stay in **BRIEF-075**.
- Item `itemType = 'charge'` rows: shown with chip "ค่าบริการ", **not tappable yet** ("ต้องระบุชื่อ" rule = BRIEF-075).

### Out (do NOT build here)
- "ส่งออเดอร์", `POST /visits/:visitId/orders`, Idempotency-Key, 409 / 403 handling, leave dialog, charge items → **BRIEF-075**.
- Open a free seat / join dialog, "สั่งออเดอร์" from the table summary sheet, live menu updates (`menu.availability_changed`, `menu.changed`, 60 s refetch), promo window labels → **BRIEF-076**.
- Item photos, menu caching across visits, persisting the cart (R6), offline ordering (cut).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call | Permission (พนักงาน has all) | Returns |
|---|---|---|
| `GET /tables` | `tables:read` | `TableList` — `currentVisit.id` = visit to order for |
| `GET /menu/categories` | `menu:read` | `MenuCategoryList` (active only) |
| `GET /menu/items` | `menu:read` | `MenuItemList` — variants **and** modifier groups inline, `availableNow`, `unavailableReason` |
- Money is a string `"120.00"` (`MoneySchema`) — do the math in satang (integers), never floats. Web reference: `app/frontend/src/lib/utils/money.ts`.
- Cart line shape = what BRIEF-075 sends: `PlaceOrderItemSchema` `{ variantId, quantity, modifierOptionIds, orderedByName, notes }`.
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Signed-in staff opens ออเดอร์ | FAB "+ ออเดอร์" shows above the tab bar and opens the seat sheet (permission gate = BRIEF-075) |
| 2 | Seat sheet loads from `GET /tables` | seats grouped เคาน์เตอร์ / โต๊ะ by `sortOrder`; seated tile opens `order/{currentVisit.id}`; free tile shows "ให้ POS เปิด" and does nothing on tap; loading / error + retry states render |
| 3 | Menu opens | header "สั่งออเดอร์ — T3"; rows in category `sortOrder` then item `sortOrder`; "เริ่มต้น" price when variant prices differ; loading / error + retry / no-result states render |
| 4 | Category chip or search text changes | list filters with no extra request; "ทั้งหมด" + empty search shows every item |
| 5 | Item has `availableNow=false` | row muted with "หมด" or "ยังไม่เปิดขาย"; tap opens nothing |
| 6 | Item sheet for โอลด์แฟชั่น (2 variants, required group "ระดับน้ำแข็ง", toppings max 2) | first available variant preselected; add with no ice → FieldError "กรุณาเลือกระดับน้ำแข็ง", nothing added; 3rd topping disabled with the max note; total on the button = (variant + options) × qty |
| 7 | Two identical adds, then a different note | one merged line qty 2 + one separate line; bar "ตะกร้า 3 รายการ · ฿…" matches the sum; ✕ and stepper update the total |
| 8 | Gates + mocks | gates pass; `EXPO_PUBLIC_USE_MOCKS=1` runs FAB → seat → menu → cart with fixtures (incl. 1 sold-out, 1 out-of-window, 1 charge, 1 multi-variant item) that pass the contracts schemas |
| 9 | Staff adds 2 lines for T3, goes back, opens T5, then T3 again | T5 starts with an empty cart; T3 still shows its 2 lines and total |

## 4. Code map
| File | Owns |
|---|---|
| `src/app/(tabs)/orders.tsx` | edit — mount `<OrderFab />` only (import + one line), so the 059 merge conflict stays one line (B4) |
| `src/components/order-entry/OrderFab.tsx` | FAB + opens the seat sheet; tested standalone (AC1) |
| `src/app/order/[visitId].tsx` | — |
| `src/components/order-entry/SeatPickTile.tsx` | seat sheet only; `components/table/SeatTile.tsx` belongs to BRIEF-062 |
| `src/components/order-entry/{SeatSheet,MenuList,ItemSheet,OptionGroup,CartSheet}.tsx` | — |
| `src/lib/api/{menu,tables}.ts` | — |
| `src/lib/order/cart-store.tsx` | `CartProvider` + `useVisitCart(visitId)` — reducer state keyed by `visitId` (B5) |
| `src/app/_layout.tsx` | edit — wrap `<AuthGate />` in `<CartProvider>` (not touched by 059) |
| `src/lib/order/{item-draft,cart,money}.ts` | `money.ts` = satang helpers for this slice (web reference `app/frontend/src/lib/utils/money.ts`) |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 1–3 · R1, R2, R6, R7 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | §4, §6–§8, §9 · seat-sheet·1–3 · cart·1 · J1 E1–E6 · R6, R7 | screens, copy, tokens |
| `app/packages/contracts/src/schemas/menu.ts` | 15-62 | menu item / variant / modifier shapes, `availableNow` |
| `app/packages/contracts/src/schemas/visits.ts` | 12-52 | `TableList`, `currentVisit` |
| `app/packages/contracts/src/schemas/orders.ts` | 144-158 | `PlaceOrderItemSchema` = cart line shape |
| `app/frontend/src/lib/utils/money.ts` | whole file | satang math reference (read, don't copy) |
| `app/frontend/src/lib/order/item-draft.ts` · `cart.ts` | whole files | same domain on the web — mirror the semantics (variant change clears options, merge key) |
| `app/backend/src/modules/order/application/order-lines.ts` | 118-130 | required-group minimum rule |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Acceptance set = the AC-mapped unit / component tests below (mobile has no e2e harness; §9 B2): written red at Step 0 and locked in `test(BRIEF-074): acceptance (red)` — `check-lock.sh` accepts `*.test.ts(x)`.
| ACs | Kind | File (expected) |
|---|---|---|
| 6, 7 | unit (pure) | `src/__tests__/lib/order/item-draft.test.ts` · `src/__tests__/lib/order/cart.test.ts` |
| 1, 2 | component | `src/__tests__/components/order-entry/SeatSheet.test.tsx` |
| 3–5 | component | `src/__tests__/app/order-menu.test.tsx` |
| 8 | command + fixture test | `src/__tests__/mocks/menu-fixtures.test.ts` + gates |

## 6. Acceptance test plan  *(e2e — component / unit acceptance set, §9 B2)*
Executor writes these at Step 0, runs them red, commits test files only as `test(BRIEF-074): acceptance (red)` — locked from then on. Fixtures from `src/mocks/*` (schema-checked, AC 8).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | `OrderFab` rendered standalone (not `OrdersScreen`, so the 059 merge cannot break it) | FAB pressed | FAB "+ ออเดอร์" visible · seat sheet opens | `src/__tests__/components/order-entry/OrderFab.test.tsx` |
| 2 | `GET /tables` mock: 2 counter seats + 2 tables, one seated (`currentVisit`) and one free | seat sheet open · tap seated · tap free · API error then retry | groups เคาน์เตอร์ / โต๊ะ by `sortOrder` · seated → navigates to `order/{currentVisit.id}` · free shows "ให้ POS เปิด", no navigation · loading skeleton, error + "ลองอีกครั้ง" refetches | `src/__tests__/components/order-entry/SeatSheet.test.tsx` |
| 3 | menu mocks (categories + items incl. one multi-variant with different prices) | menu route mounts for T3 · API error | header "สั่งออเดอร์ — T3" · rows in category then item `sortOrder` · "เริ่มต้น ฿x" on the multi-variant row · loading / error + retry / "ไม่พบเมนูที่ค้นหา" states | `src/__tests__/app/order-menu.test.tsx` |
| 4 | menu loaded | pick a category chip · type "jame" · clear | list filters with no extra request (fetch mock call count unchanged) · "ทั้งหมด" + empty search shows all | `src/__tests__/app/order-menu.test.tsx` |
| 5 | one `sold_out`, one `out_of_window` and one `charge` item | tap each row | muted rows with "หมด" / "ยังไม่เปิดขาย"; charge row with chip "ค่าบริการ" · no sheet opens for any of them | `src/__tests__/app/order-menu.test.tsx` |
| 6 | โอลด์แฟชั่น: 2 variants, required group "ระดับน้ำแข็ง" (min 1, max 1), toppings (max 2) | open sheet · add without ice · pick 3 toppings · set qty 2 | first available variant preselected · "กรุณาเลือกระดับน้ำแข็ง", cart unchanged · 3rd topping disabled + max note · button total = (variant + options) × 2 in satang | `src/__tests__/lib/order/item-draft.test.ts` |
| 7 | empty cart | add the same line twice · add with a different note · stepper +1 · ✕ one line | one merged line qty 2 + one separate line · bar "ตะกร้า 3 รายการ · ฿…" equals the sum · totals follow stepper and ✕ | `src/__tests__/lib/order/cart.test.ts` |
| 8 | `EXPO_PUBLIC_USE_MOCKS=1` fixtures (1 sold-out, 1 out-of-window, 1 charge, 1 multi-variant) | parse each fixture with the contracts schemas | every fixture passes `MenuItemListSchema` / `MenuCategoryListSchema` / `TableListSchema` | `src/__tests__/mocks/menu-fixtures.test.ts` |
| 9 | `CartProvider` with two visits | add 2 lines to visit A · read visit B · read visit A again (unmount / remount the consumer in between) | B is empty · A still has 2 lines and the same total | `src/__tests__/lib/order/cart-store.test.tsx` |

## 7. Run proof
```text
Android dev build against the dev backend over the tunnel → FAB → a seated table → add ช้างดราฟต์ ×2 + one item with options → cart total equals the POS price for the same lines. Screenshots dark + light (mobile.md).
If the dev menu has no multi-variant item with a required modifier group, create one in the POS menu editor first and name it in the handoff (§9 B3).
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 (approved 2026-10-10) — FAB, seat sheet, menu, item sheet, cart sheet. Tokens (Dry Run 2026-12-09): `--accent-soft`, `--line-accent`, `--danger` already in `app/mobile/src/global.css:31-34, 81-84`; step 1 adds only `--surface-bar` and `--shadow-raised` from `docs/design/tokens-v2.css:20, 58, 79, 109`. `--fs-subhead` / `--text-title` (CD-14 §7) exist nowhere → use the nearest existing type classes, no new token. Do **not** override HeroUI `--radius` (8 px, global); sheets use `rounded-xl` (12 px). No blur on the cart bar (no package) — solid `--surface-bar`.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none`
- **Pre-decided:** no new package · cart = `useReducer` state held by a root `CartProvider`, keyed by `visitId` (no Zustand, no new package — B5) · search/filter client side · free seats locked for everyone until BRIEF-076. Source: Field, Rev 1 Draft approved in session, 2026-12-09.
  - **B1** No dependency on BRIEF-059: the FAB shows for every signed-in staff member; the `orders:create` gate moves to BRIEF-075. Source: Field, in session, 2026-12-09.
  - **B2** Mobile acceptance set = AC-mapped component / unit tests (§6), written red at Step 0 and locked — rule for every mobile brief. Source: Field, in session, 2026-12-09.
  - **B3** Run proof data: if missing, the executor creates the multi-variant item with a required modifier group in the POS menu editor and names it in the handoff. Source: Field, in session, 2026-12-09.
  - **B5** One cart per visit, kept in memory while the app runs (CD-14 R6 / requirements R7) — built once here instead of route state now and a rewrite in 075. Source: Field, in session, 2026-12-09.
  - **B6** Fix round 4 scope (audit notes, Field, in session, 2026-12-12) — fix in this brief, no rework later:
    - O1 `CartBar` background = an opaque surface token already in `global.css` (`--surface-bar` itself unchanged); bar text never shows rows through it.
    - O2 `SeatSheet` body scrolls: add `SheetScrollView` to `src/components/ui/sheet-inputs.tsx` (DR-061 Amendment 1 allows `BottomSheetScrollView` there only); every seat, counters included, reachable at 360×780.
    - O3 `AuthGate`: signed out on any route except the login route → redirect to login (not only `(tabs)`); covers `/order/[visitId]` and BRIEF-060's `ticket/[ticketId]`. New test in `src/__tests__/` (non-locked file).
    - O5 (a) the global gear button never draws over an open sheet — Builder's choice: z-order or hidden while a sheet is open; (b) the add Toast never covers the header back button — Builder's choice: offset below the header, or bottom above the cart bar; (c) "เพิ่มลงตะกร้า · ฿{price}" on one line at 360 px — copy unchanged, layout only.
    - O7 synthetic Thai bold: replace `font-bold` / `font-semibold` on the Regular family with the real-weight font tokens in `(tabs)/more.tsx`, `(tabs)/orders.tsx`, `auth/LoginView.tsx`, `order/OrderCard.tsx`.
    - O8 WHY comment at `components/ui/sheet-inputs.tsx` `SheetTextInput`: copied class names come from heroui-native 1.0.10 `Input` (file path) — re-check on any heroui-native upgrade; add the same line to `docs/BACKLOG.md`.
    - Locked tests unchanged. Run proof: emulator screenshots dark + light for O1, O2 (counter seats visible), O3 (deep link signed out → login), O5 a–c, O7 (each screen).
  - **B4** FAB lives in `src/app/(tabs)/orders.tsx` as CD-14 draws it — owner-accepted overlap with BRIEF-059 (workflow §3.4): 074 merges only after 059; before S the executor runs `git merge origin/main` and reconciles `orders.tsx` by hand (keep 059's queue, add the FAB). Source: Field, in session, 2026-12-09.

## 10. Dry Run — walk the build steps (before Ready)
To do before Ready: a **fresh agent with only this brief and the repo** walks §11 step by step (workflow §3.2). Rev 1's fact check (below) is input, not the walk.
Walked 2026-12-09 by a fresh agent (brief + repo only, origin/main 69e3a78); gaps closed below.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new: 6 test files under `src/__tests__/` | jest-expo + RNTL (`jest.config.js:1-11`, `jest.setup.js:1` sets mocks), `expo-router` mock pattern (`__tests__/app/login.test.tsx:19-23`); `check-lock.sh:23` accepts `*.test.ts(x)` | locked names not given → Builder's choice row; AC1 on `OrdersScreen` would break after the 059 merge → AC1 tests `OrderFab` standalone; AC8 render part → moved to AC5 |
| 1 | `src/global.css` | 2 of 4 tokens already on main (`:31-34, 81-84`); `--surface-bar`, `--shadow-raised` in `tokens-v2.css` | stale Rev 1 fact + `--radius` override → §8 rewritten |
| 2 | new `src/lib/order/item-draft.ts`, `money.ts` | no satang helper on mobile (`lib/utils/format.ts:1-7`) | where helpers live → `lib/order/money.ts` (code map); required rule → `order-lines.ts:124`; FieldError copy → CD-14 §6 |
| 3 | new `src/lib/order/cart.ts` | `PlaceOrderItemSchema` `orders.ts:144-154` | merge key → mirror web `app/frontend/src/lib/order/cart.ts` (Read list) |
| 4 | new `lib/api/{menu,tables}.ts`, `mocks/{menu,tables}.ts` | `apiClient` `client.ts:44`; pattern `lib/api/auth.ts`; mocks `mocks/tickets.ts:8-17`; `@bar/contracts` dep (`package.json:6`) | fixture data + query keys → Builder's choice rows |
| 5 | `orders.tsx` (mount only), new `OrderFab`, `SeatTile`, `SeatSheet` | BottomSheet, Skeleton exist in heroui-native 1.0.10 | FAB in loading / error states: shows in every state (mounted outside the early returns) — Builder keeps it visible; "92 above bottom" = above the tab bar (CD-14 §7) |
| 6 | new `src/app/order/[visitId].tsx`, `MenuList` | Expo Router auto-registers; `AuthGate.tsx:17` guards `(tabs)` only; SearchField, TagGroup, Chip exported | seat label source → `seat` route param (§2); route file ≤ 100 lines (`mobile.md:90`) — logic in components |
| 7 | new `ItemSheet`, `OptionGroup`, `CartSheet` | RadioGroup, Checkbox, FieldError, TextField exist; **no CheckboxGroup** | → Builder's choice (compose `Checkbox`); Toast "เพิ่ม … แล้ว" + row badge (CD-14 J1 E4) are in scope — HeroUI Toast exists |
| 8 | merge `origin/main` + gates + device | needs 059 on main (tip `91615d2`, handoff BLOCKED on device run) | merge waits for 059 (B4); AC1 standalone test is merge-safe; a locked test that still breaks after the merge → `Approved-by: Field (e2e-change)` path |

**Builder's choice**
| Item | Bound |
|---|---|
| Qty stepper (no HeroUI Native NumberField) | two Buttons + text inside `src/components/order-entry/`; name it in the handoff |
| Private helper / file split | inside the code-map folders, no new exports outside `src/lib/order/` |
| Names the Step 0 tests lock: `lib/api/{menu,tables}.ts` function names, mock setters, testIDs | executor picks them at Step 0; they are locked by its own lock commit; list them in the handoff |
| Checkbox group for multi-select modifiers | compose `Checkbox` rows inside `OptionGroup.tsx` |
| Fixture names / prices | CD-14 sample data (โอลด์แฟชั่น, ช้างดราฟต์ …); tests assert totals computed from the fixtures |
| `--shadow-raised` on Android | if Uniwind cannot render the box-shadow, omit it on Android and say so in the handoff |
| Query keys | `["tables"]`, `["menu","categories"]`, `["menu","items"]` (match the web keys where they exist) |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:51-54` (origin/main 69e3a78) | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | 010 (#129) and 022 (#135) merged · overlap with BRIEF-059 on `src/app/(tabs)/orders.tsx` (059 diff) | owner-accepted (§9 B4): merge after 059 |
| C | Design snapshot approved; tokens/font match *(ui)* | `docs/design/source/CD-14/` (approved 2026-10-10) · token gaps in §8 | pass with §8 mapping |
| D | Run proof feasible *(runproof · ui)* | POS menu editor exists (BRIEF-040, 044, 045) | §9 B3 — executor creates the item if missing |
| E | Every Read list section exists and names the exact rows | Dry Run 2026-12-09: menu.ts:15-62, visits.ts:12-52, orders.ts:144-154, money.ts, requirements Flow 1–3 (:26-28) + R1/R2/R6/R7 (:40-46), CD-14 §4 (:78), §6–§9 (:95-123), seat-sheet / cart (:53-54), J1 (:91), R6/R7 (:29-30) — "R-a" replaced by §9 | pass |

**Executor scan:** not required — no hard flag

**Rev 1 planner check (2026-11-05, Cowork — old format, kept as evidence):**
| Check | Verified against repo | Result |
|---|---|---|
| Existing schema / entities | `app/packages/contracts/src/schemas/menu.ts:15-62` (option, group `minSelect`/`maxSelect`, variant, item `availableNow`/`unavailableReason`) · `visits.ts:12-52` (`TableList`, `currentVisit`) · `orders.ts:144-158` (`PlaceOrderItemSchema`) | all fields exist; no backend change |
| Wiring & protected files | `app/backend/src/modules/menu/infrastructure/http/menu.controller.ts:36-54` (`GET menu/categories`, `menu/items`, `menu:read`) · `venue/infrastructure/http/tables.controller.ts:34-35` (`GET /tables`, `tables:read`) · `providers/database/migrations/1763200000000-IamCore.ts:79-92` (พนักงาน has `menu:read`, `orders:create`, `tables:read`) · touches only `app/mobile/src/**` | no protected file |
| Packages & peer versions | `app/mobile/package.json` — `heroui-native` `1.0.10` ships `bottom-sheet`, `radio-group`, `checkbox`, `search-field`, `tag-group`, `chip`, `skeleton`, `toast` (`node_modules/heroui-native/lib/typescript/src/components`) | **no new package**; no NumberField in HeroUI Native → qty stepper = two Buttons + text (custom, name it in the PR) |
| Gate scripts exist | `app/mobile/package.json:45-48` (`lint`, `typecheck`, `test`, `export:check`) | all exist |
| E2e harness & isolation | n/a — mobile has no e2e harness (workflow §2) | component + unit tests only |
| Dependencies merged · parallel overlap | `git log main`: BRIEF-002 merged (#25); **010, 022, 059 not merged** (Ready on local branches only) | **stays Draft** until 059 is on `main` · no parallel mobile brief planned |
| UI tokens & components | `docs/design/CD-14-handoff.md` §7–§8 vs `app/mobile/src/global.css` (BRIEF-010 maps tokens) | `--surface-bar`, `--accent-soft`, `--line-accent`, `--shadow-raised` exist in `docs/design/tokens-v2.css` → mapped in Build step 1 (on `main`, `src/global.css` is still the 7-line scaffold; 010 adds its own set). **`--r-sheet` (CD-14 §7) is not in tokens-v2** → use `--radius` (12 px); no new token |
| Contract nullability vs DB | `menu.ts:47-56` (`description`, `imageUrl`, `station`, `unavailableReason` nullable) | UI never `?? ''` on these; `station` unused here |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Write the §6 acceptance tests → run red → commit test files only `test(BRIEF-074): acceptance (red)` (lock) → push | red output in handoff | 1–9 |
| 1 | Map the extra CD-14 tokens into `src/global.css` | build green | — |
| 2 | `src/lib/order/item-draft.ts` — defaults, option toggle (max), validation, line price (satang) | unit green | 6 |
| 3 | `src/lib/order/cart.ts` — reducer: add (merge), qty, remove, totals · `cart-store.tsx` — `CartProvider` keyed by `visitId`, mounted in `src/app/_layout.tsx` | unit green | 7, 9 |
| 4 | `src/lib/api/menu.ts`, `src/lib/api/tables.ts` + `src/mocks/*` fixtures (schema-checked) | unit green | 8 |
| 5 | `SeatTile` + `SeatSheet` + FAB on ออเดอร์ (no permission gate, B1) | component green | 1, 2 |
| 6 | Menu route + `MenuList` (chips, search, states) | component green | 3–5 |
| 7 | `ItemSheet` + `CartSheet` (bar + sheet) | component green | 6, 7 |
| 8 | `git merge origin/main` (after 059 lands, B4) → gates → run proof on the device + screenshots | all gates green, proof recorded | all |

## Open questions (Field · in-design items: Metee, DR-057)
- ~~**Q1 — Feature folder?**~~ **Resolved 2026-11-15:** `features/staff-order-entry/` created (requirements); CD-14 stays the approved design. Take order spans 3 briefs (074–076) → workflow §2 says Feature Tier. *Cowork recommends:* skip — CD-14 handoff is already the approved spec and no contract changes; each brief stays standalone.
- ~~**Q2 — Order in Metee's queue.**~~ **Superseded 2026-12-09:** 059 (DR plan, Sat) and 074 (Metee) run in parallel; 074 merges after 059 (§9 B4).
- ~~**Q-lock — mobile acceptance tests.**~~ **Resolved 2026-12-09 (§9 B2):** `e2e` on; the AC-mapped component / unit tests are the acceptance set, red at Step 0, locked — for every mobile brief.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) — CD-14 split into 074 (cart) / 075 (send) / 076 (open seat + live) |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
| 4 | 2026-12-09 | Kit build ccfe650 header (UI, Run with) · `e2e` on with §6 acceptance plan (B2) · no dependency on 059, FAB without permission gate (B1, AC1) · run-proof data (B3) · FAB in `orders.tsx`, merge after 059 (B4) · Step 0 = lock. Dry Run (fresh agent) walked; 15 gaps closed (cart lifetime → B5, per-visit cart now, AC9): `OrderFab` standalone, seat param, checkbox composition, required rule, copy, tokens / radius / blur, satang helpers, Read list additions, Builder's choice rows. |
| 4 | 2026-12-09 | **Ready** — Field, in session ("ready นะ"), 2026-12-09. |
| 4 | 2026-12-11 | Seeded on the brief branch from main 00ccdd8 (brief was committed to main before the worktree existed) — no scope or AC change. |
| 5 | 2026-12-12 | B6 fix round 4 scope from the audit notes (O1, O2, O3, O5, O7, O8), Field in session. Ready kept. |
| 5 | 2026-12-12 | DR-060 (was DR-056) Approved A: compact seat tile renamed `SeatPickTile` in order entry (062 owns `table/SeatTile`). Ready kept. |
| 5 | 2026-12-12 | DR-050 → DR-061, DR-054 → DR-062 (numbers taken on main, audit #R9-1). |
| 5 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
