# Handoff — BRIEF-075 Staff app: take order ② — send the order, retry safely, sold-out / closed / no-permission

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5) · **Brief revision** 5 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-075-mobile-order-send` (worktree `.worktrees/BRIEF-075`) |
| **Status** | Audit PASS — round 3 re-audit on `da1bc7a1` (0 open Must fix). |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `da1bc7a1` (S, fix round 3) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49101064844

**CI on S:** `checks` green · `ci` (gate) red because the `lock` job fails: `check-lock.sh` — `84dcf6c edits docs/briefs/BRIEF-075-mobile-order-send.md without 'Approved-by: <owner> (session)'`. `84dcf6c` is Field's own merge of PR #205 (BRIEF-130) on `main`. It is listed because `7a6e680b` (the main merge, brief = main's version + seed row) makes the brief non-identical to either parent, so the path-limited `git rev-list SEED..HEAD -- <brief>` walks into main's history. Not a content problem (`git diff origin/main -- <brief>` = the seed row Field approved in `7783abb`); the script is kit enforcement, so it needs Field.


## Gates
Run in `app/mobile` after merging `origin/main` (84dcf6c, BRIEF-130) into the branch, contracts rebuilt.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` | 0 | |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |
| Unit / acceptance | `pnpm --filter @bar/mobile test` | 0 | 44 suites, 218 passed |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | |
| Bans | `scripts/field-kit/check-bans.sh origin/main` | 0 | pass |

One earlier full `test` run (before the merge, while the machine was busy) had 1 failed test out of 218. The next three full runs were 218/218; the failing test was not captured. The suite has time-based realtime cases (3–4.5 s timeouts in `orders-live.test.tsx`), which are the likely cause under load. Not reproduced.

## Acceptance lock
Lock commit `77656807` (pushed right after Step 0). CI run on the lock: https://github.com/khaijeaw65/bar-management-system/actions/runs/49075834276 — **cancelled** (superseded by the step-1 push 2 min later). CI on the next commit `7346cd0`: https://github.com/khaijeaw65/bar-management-system/actions/runs/49075906246 — `lock: success`, `checks: failure` (red as expected). The red proof is the local run at the lock — 8 suites, 9 failed / 9 passed:
```text
cart-send.test.ts      × 6  Received: undefined · TypeError: (0 , _cart.markUnavailable) is not a function
own-order-toast.test   × own id → no Toast: Expected length: 0, Received length: 1 ("ออเดอร์ใหม่ T3")
order-leave.test       × discard: Unable to find an element with testID: cart-discard
order-menu.test (U1)   × a charge row opens the item sheet: Unable to find testID item-sheet
order-send / usePlaceOrder / ItemSheet-charge / OrderFabGate: Cannot find module (lib/api/orders, OrderFabGate) — C4 accepts import-error red
```
Already true at the lock: own-order Toast for another staff id and for `createdBy: null` (2 cases); header back keeps the cart (1 case).

Names used (never guessed): `OrderSchema`, `PlaceOrderRequestSchema`, `UnavailableLineSchema`, `StaffRefSchema` (staffId is a UUID) → `app/packages/contracts/src/schemas/orders.ts:6-9, 125-196` · error envelope `{status, code, message, data}` → `app/backend/src/common/filters/http-exception/http-exception.filter.ts:52-59` · `ITEM_UNAVAILABLE` data `{ details }` → `app/backend/src/modules/order/application/order-lines.ts:136-143` · closed / missing visit codes → `visit.service.ts:75-80` · menu fixtures, T3 visit id → `src/mocks/menu.ts`, `src/__tests__/app/order-menu.test.tsx:15-18`.

Shared test helper: `app/mobile/test/order-entry.tsx` (part of the lock) — renders the menu route with the real cart store, adds the CD-14 J1 cart, builds a schema-checked 201 `Order`.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (session)` | `7783abb` | `docs/briefs/BRIEF-075-mobile-order-send.md` — one Changelog row: seeded on the brief branch from main c34ec4a (brief reached main before the worktree existed), no scope or AC change. Relayed by Metee in session. | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `77656807` | U1 — `src/__tests__/app/order-menu.test.tsx`: title of the AC-5 case, `charge` dropped from the "opens nothing" loop, new case "a charge row opens the item sheet (BRIEF-075 AC-6, C1)". Exact diff shown; relayed by Metee. | 2026-12-13 |
| `Approved-by: Metee (session)` | `48c5985` | `NewCartLine.itemType` optional, set by `toNewCartLine` only for charge items — keeps BRIEF-074's locked `cart.test.ts` / `item-draft.test.ts:139` shape (DR-057). | 2026-12-13 |
| `Approved-by: Metee (session)` | `2c8f70e` | File split for `mobile.md` limits (`ItemFooter`, `CartFooter`, `SendAlert`, `ToneChip` shared by `MenuRow` / `CartLineRow`); `NamePicker` `label` prop optional, default "สั่งโดย" (DR-057 file split). | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `170cf59` | `app/mobile/jest.setup.js` — one line `require('react-native-gesture-handler/jestSetup');` above the gorhom mock: HeroUI Dialog's `PortalGestureRoot` mounts `GestureHandlerRootView`, which throws under Jest without it (AC-7 discard dialog). Relayed by Metee. | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `e0ab6836` | Fix round 1, audit #3 — locked `src/__tests__/app/order-send.test.tsx:175` (AC-5 cart·7): `getByTestId('cart-send')…toBeDisabled()` → `queryByTestId('cart-send')…toBeNull()`, so cart·7 can match the CD-14 board (footer holds only "กลับไปคิวออเดอร์"). Field chose "match board + edit locked test" in session, relayed by Metee. | 2026-12-13 |
| `Approved-by: Metee (session)` | `7a6e680b` | Merge of `origin/main` `691c752c` (BRIEF-060, DR-064, BRIEF-132) into the branch. `docs/briefs/BRIEF-075-mobile-order-send.md`: main's version taken, branch seed Changelog row re-appended (net content vs `main` = the seed row Field OK'd in `7783abb`); `lib/api/orders.ts` + `mocks/orders.ts` add/add conflicts resolved by keeping both sides (060 `getOrder` / `fetchMockOrder` + 075 `placeOrder` / `placeMockOrder`). Inside `app/mobile/**` — DR-064. | 2026-12-13 |

## Pre-handoff review
self-review (builder; no subagent run) · standard · 1 Must fixed (`OrderFabGate` remount re-fetched `/me/permissions` → BRIEF-059 `orders-actions` AC-6 count 2 ≠ 1; fixed with `useCanCreateOrders`, `refetchOnMount: false`) · 1 Suggest open · 2026-12-13

Open: an item added while the cart is locked (pending / ambiguous failure) is dropped silently — the item sheet closes with no Toast. The menu stays tappable meanwhile; CD-14 draws no state for it.

**Needs an independent review** — runtime code changed and the review above was by the builder; the audit (Cowork) covers it.

## Brief check
pass · 2026-12-13 — brief Ready Rev 5 (Field); gaps found at execute: 3 — seed commit for a brief already on main (closed: Field OK, row above), `itemType` vs 074's locked shape (closed: Metee, DR-057), Dialog needs the RNGH jest mock (closed: Field e2e-change). Gate baseline on `main`: green (CI run 49070608790 on c34ec4a).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Mock error switch | `setMockPlaceOrderError(kind)` + env `EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR` (network · sold_out · out_of_window · closed · forbidden · validation); mock replays the same order for a reused key | inside `src/mocks/`, dev only; env lets the running app show each error (AC-8) |
| Navigate-to-orders | `router.dismissTo('/(tabs)/orders')` (`ORDERS_TAB` in `hooks/useOrderSent.ts`); used by 201, "กลับไปคิวออเดอร์" and discard | explicit target, not `router.back()` (076 adds a Tables-tab entry) |
| Component splits | `ItemFooter`, `CartFooter`, `SendAlert`, `ToneChip`, `DiscardCartDialog` in `components/order-entry/` | `mobile.md` limits (ItemSheet 141 → 120 lines); no behaviour change |
| "ทิ้งตะกร้า" placement | cart sheet footer, below the total and "ส่งออเดอร์", HeroUI Button `danger`; off while a send is pending | as bound |
| Reducer action names | `sendStart {key}` (sets key + sending in one action, instead of a separate `setKey`), `sendFailed {failure, dropKey?}`, `clearFailure`, `reset` | reducer stays pure; key generated in the hook |
| Failure mapping | `lib/order/send-failure.ts` `toSendFailure`: non-`ApiError` (e.g. unreadable 201) → network (ambiguous); `ITEM_UNAVAILABLE` without readable details → rejected | brief §2 table; private helper |
| 403 re-enable | permissions query invalidated once on 403; failure cleared when a fetch **newer than the failure** contains `orders:create` | brief §2 403 row |
| Alert copy | `lib/order/send-copy.ts`; retry / back buttons live only inside the Alert, the main button stays "ส่งออเดอร์" / "กำลังส่ง…" | CD-14 cart·5–11, C6 |
| `ApiError.data` | the envelope's `data` field (so `error.data.details`) | brief "`data.details[]`" |

## Questions the brief did not answer
- The brief's §6 says session id `staff-me`; `StaffRefSchema.staffId` is a UUID, so a non-UUID id fails `OrderCreatedPayloadSchema` and the Toast never shows. Tests use UUID ids (`ME_STAFF_ID`).
- A brief that is already on `main` when executed has nothing to "move" in the seed; CI's `check-lock.sh` still needs a `docs(BRIEF-###): Ready` commit touching the brief. Same as BRIEF-074 — worth a workflow note.
- HeroUI Dialog needs gesture-handler's jest mock — any brief that adds a Dialog / Select hits it; now in `jest.setup.js`.

## Read beyond the Read list
- `app/backend/src/common/filters/http-exception/http-exception.filter.ts` and `order-lines.ts:15-60, 130-143` — exact error envelope and `ITEM_UNAVAILABLE` data shape for `ApiError.data`.
- `src/__tests__/app/orders-live.test.tsx`, `orders-actions.test.tsx`, `OrderFab.test.tsx`, `ItemSheet.test.tsx`, `cart.test.ts`, `item-draft.test.ts` — patterns to mirror, and which locked tests the changes must keep green.
- `heroui-native` dialog / button / `portal-gesture-root` sources — Dialog parts, `isDisabled` → `disabled`, the Jest crash.
- `docs/features/staff-order-entry/ui.md` Action table + strings (cart copy).

## Run proof
Android emulator `Medium_Phone_API_36.1` (API 36), dev client `com.barmanagement.staff`, Metro from this worktree at this commit. Backend from this worktree: `PGHOST=192.168.1.181 PORT=3011 node --env-file=.env dist/main.js` behind `ngrok http --url=<LINE_CALLBACK_URL domain> 3011` (health 200 local and through the tunnel); app `EXPO_PUBLIC_USE_MOCKS=0`, `EXPO_PUBLIC_API_URL=https://<domain>/api`, signed in with LINE by Metee. Seat **T1** (visit `c3c43863-…5329`, already open on the dev DB) instead of T3 — T3 had no open visit and staff cannot open one. Screenshots in `.field-kit/proof/BRIEF-075/` (untracked).

| Step (brief §7) | Result |
|---|---|
| 1. Phone sends an order → POS shows it within ~2 s | ✅ T1, 2× ช้างดราฟต์ → `201`, order `8e7d46e5…` (#0001); app moved to Orders tab, "ใหม่" filter (`AC1-sent-orders-tab-new-filter-real-dark.png`). **Timed POS check (fix round 1):** web POS `/pos/orders` (`pnpm dev` from this worktree, `NEXT_PUBLIC_API_URL=http://localhost:3011/api`, Demo ผู้จัดการ sign-in) open while the phone sent 1× ช้างดราฟต์ on T1. A `MutationObserver` in the page took `Date.now()` when "#0004" appeared; host clock before `adb shell input tap` on ส่งออเดอร์ = 1797155319237, seen = 1797155320864 → **1.63 s tap → on the POS board**. `AC1-pos-board-new-4-real.jpg` (ใหม่ 4) · `AC1-pos-board-0004-T1-real.jpg` · phone `AC1-cart-T1-before-timed-send-real-dark.png` / `AC1-phone-after-timed-send-real-dark.png`. |
| 2. Replay with the same `Idempotency-Key` → same order | ✅ Replayed the exact captured request (same body, headers, key `4fc784fd…`) through the ngrok inspector API (`POST 127.0.0.1:4040/api/requests/http`) — the token never left ngrok. Response `201`, same order id `8e7d46e5…`; `order_record` for T1 held 1 order. |
| 3. Airplane mode during a send → one order | ✅ `cmd connectivity airplane-mode enable` → send → cart·6, cart locked (`AC3-airplane-mode-cart6-locked-real-dark.png`); disable → "ลองส่งอีกครั้ง" → `201`, order `38dd942e…` (#0002); T1 count 2 (one new). |
| 4. Item sold out → void line + cart·5 | ✅ Cart สิงห์ดราฟต์ + ช้างดราฟต์; `menu_item.is_available` for สิงห์ดราฟต์ set `t → f` in the DB (the menu module has no web toggle running here), send → `409 ITEM_UNAVAILABLE`, only สิงห์ void, cart·5, send off (`AC4-sold-out-one-void-line-cart5-real-dark.png`); restored `f → t` 1 s later. Removed the void line → send → `201`, order `7b6ee911…` (#0003) with 1× ช้างดราฟต์. |
| 5. Mocks mode, each error | ✅ `EXPO_PUBLIC_USE_MOCKS=1` + `EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR` = `network` · `sold_out` · `out_of_window` · `closed` · `forbidden` · `validation` · unset. Each showed the CD-14 state; see the AC check. |

Dev-DB and settings changes (all put back, except the rows a run proof has to create):
- Migrations `ShiftCore1764200000000` and `FinanceCore1764300000000` (already on `main`) applied by `migration:run` before the backend start.
- 4 orders created on T1 by the proof: `8e7d46e5…`, `38dd942e…`, `7b6ee911…` and #0004 from the timed POS check (status `pending`, left in place).
- `menu_item` สิงห์ดราฟต์ `is_available` `t → f → t`; the trigger moved its `updated_at` to 2026-12-13 09:24:40 UTC (was 2026-12-12 10:43:39 UTC); `updated_by` unchanged (direct SQL).
- Mocks run, `forbidden`: `orders:create` removed from `src/mocks/permissions.ts` for that run only (FAB hidden, AC-9); restored with `git checkout`.
- Emulator night mode yes → no → yes for the light shots; airplane mode on → off.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ tests · ✅ device (real API + mocks) · ✅ POS 1.63 s | `order-send.test.tsx` AC-1 · `own-order-toast.test.tsx` (3 cases) · run proof step 1 | real: `AC1-pos-board-0004-T1-real.jpg` · `AC1-pos-board-new-4-real.jpg` · `AC1-cart-T1-before-send-real-dark.png` · `AC1-sent-orders-tab-new-filter-real-dark.png` · mocks: `AC1-sent-orders-tab-new-filter-toast-mock-dark.png` · `…-light.png` |
| 2 | ✅ tests · ✅ device (mocks) | `usePlaceOrder.test.tsx` (hook: 1 call for 3 sends; screen: "กำลังส่ง…", stepper ignored) · `cart-send.test.ts` | `AC2-pending-sending-label-mock-dark.png` ("กำลังส่ง…", buttons off) |
| 3 | ✅ tests · ✅ device (real API + mocks) | `order-send.test.tsx` AC-3 (same key on retry) / AC-4 (new key after removal) · `cart-send.test.ts` · run proof steps 2–3 | real: `AC3-airplane-mode-cart6-locked-real-dark.png` · mocks: `AC3-network-failure-cart6-locked-mock-dark.png` · `…-light.png` · `AC3-locked-after-stepper-and-remove-taps-mock-dark.png` (+ and ✕ tapped, no change) |
| 4 | ✅ tests · ✅ device (real API + mocks) | `order-send.test.tsx` AC-4 ×2 · run proof step 4 | real: `AC4-cart-before-sold-out-real-dark.png` · `AC4-sold-out-one-void-line-cart5-real-dark.png` · mocks: `AC4-sold-out-void-line-cart5-send-off-mock-dark.png` · `AC4-sold-out-void-line-cart5-mock-light.png` · `AC4-promo-ended-void-line-cart9-mock-dark.png` · `AC4-void-line-removed-alert-cleared-mock-light.png` |
| 5 | ✅ tests · ✅ device (mocks) | `order-send.test.tsx` AC-5 ×2 | `AC5-table-closed-cart7-send-off-mock-dark.png` · `AC5-back-to-queue-mock-dark.png` · `AC5-reopen-T3-cart-cleared-mock-dark.png` · `AC5-forbidden-cart11-send-off-mock-dark.png` |
| 6 | ✅ tests · ✅ device (mocks) | `ItemSheet-charge.test.tsx` · `order-menu.test.tsx` (U1) | `AC6-charge-name-required-mock-dark.png` · `AC6-charge-name-picked-add-enabled-mock-dark.png` · `AC6-cart-charge-chip-send-discard-mock-dark.png` |
| 7 | ✅ tests · ✅ device (mocks) | `order-leave.test.tsx` ×2 | `AC7-discard-dialog-mock-dark.png` · `AC7-back-keeps-cart-mock-dark.png` |
| 8 | ✅ | gates pass; mocks return each error (`src/__tests__/mocks/orders.test.ts`); run proof steps 1–5 | see AC 1, 3–5, 10 |
| 9 | ✅ tests · ✅ device | `OrderFabGate.test.tsx` ×4 (with / without / loading / error) | real: `AC9-queue-fab-shown-real-dark.png` · mocks: `AC9-queue-fab-shown-mock-dark.png` · `AC9-queue-fab-hidden-without-orders-create-mock-dark.png` |
| 10 | ✅ tests · ✅ device (mocks) | `order-send.test.tsx` AC-10 | `AC10-validation-message-no-retry-mock-dark.png` · `AC10-cart-editable-after-4xx-mock-dark.png` |

## Disclosures
- **Spec vs reality gaps:** `staff-me` → UUID (above). The brief says the hook "dispatches `setKey`"; one `sendStart {key}` action does it.
- **Compromises:** adds while locked are ignored without feedback (Suggest above).
- **Callers affected:** `useMyPermissions` (new `useCanCreateOrders` beside it; existing return unchanged) — BRIEF-059 queue suites re-run green. `useQueueFilter` (initial filter from the request store) — `useQueueFilter.test.ts`, `orders*.test.tsx` green. `MenuRow` chip moved to `ToneChip` — `order-menu.test.tsx` green. `QtyStepper` new optional `isDisabled`.
- **Files outside the code map:** `src/lib/order/send-failure.ts`, `src/lib/order/send-copy.ts` (pure helpers for `usePlaceOrder` / the sheet) · `src/hooks/useOrderSent.ts` (keeps the route under 100 lines) · `src/components/order-entry/{ItemFooter,CartFooter,SendAlert,ToneChip,QtyStepper}.tsx` (splits / disabled prop) · `src/hooks/useMyPermissions.ts` (new `useCanCreateOrders` beside the existing hook — its own query with `refetchOnMount: false`, so the 3 `OrderFabGate` mounts on the orders tab do not refetch `/me/permissions`, which kept BRIEF-059 orders-actions AC-6 green) · `src/components/order-entry/{VoidLineRow,CartPanel}.tsx` (fix round 1: board void line; route JSX limit) · `test/order-entry.tsx` (shared acceptance helper) · new unit tests `client-error-data.test.ts`, `lib/api/orders.test.ts`, `mocks/orders.test.ts`, `send-failure.test.ts`.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** new optional dev env key `EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR` (mocks only; not added to `.env.example`). No migrations.

### Fix round 1 — `0ec08735`
Main merged first: `7a6e680b` (origin/main `691c752c` — BRIEF-060, DR-064, BRIEF-132; done by the session "BRIEF-075: sync with main"; `lib/api/orders.ts` + `mocks/orders.ts` keep both sides). Gates after the fixes: `pnpm --filter @bar/mobile lint` 0 · `typecheck` 0 · `test` 0 (53 suites / 262 tests) · `export:check` 0 · `scripts/field-kit/check-bans.sh` 0.
- #1 [A8 · D2] ✓ §7 step 1 run on the web POS board: 1.63 s tap → "#0004 · T1" seen (Run proof row 1, `AC1-pos-board-*.jpg`).
- #2 [P3] ✓ `src/hooks/useMyPermissions.ts` listed under *Files outside the code map* with its reason.
- #3 [U2 · D2] ✓ cart·6 footer primary "ลองส่งอีกครั้ง", Alert without buttons (`93429f45`); cart·7 footer holds only secondary lg "กลับไปคิวออเดอร์", no send / discard (`e0ab6836`, locked AC-5 line changed with `Approved-by: Field (e2e-change)`). Proof: `CartSheet-board.test.tsx` cart·6 + cart·7 cases — red on the old components (cart·6 run shown: 2 failed), green now. The old *Builder's choices* "Alert copy" placement no longer applies.
- #4 [U2] ✓ `VoidLineRow` (`93429f45`): void-tinted card, "{qty}× name" + "หมด" / "หมดเวลาโปร" chip, void message, struck faint price, danger "ลบออก", no stepper. Proof: `CartSheet-board.test.tsx` cart·5 case red on the old `CartLineRow`, green now; locked AC-4 cases green. Trash icon from the board not added (no icon colour token wiring in this sheet yet).
- #5 [R1] ✓ `OrderMenuScreen` JSX 43 → 28 lines (`CartPanel` holds the cart sheet + discard dialog) (`93429f45`).
- Not in the list, not fixed: Suggest #6 (`mocks/orders.ts` `?? ''` / `?? 'T3'`), Suggest #8 (AC-7 confirm-result shot), O3 (Alert tint / send icon).
- Shots retaken after the fix (emulator, mocks, dark): `AC3-fix1-cart6-footer-retry-mock-dark.png` · `AC4-fix1-cart5-void-card-mock-dark.png` (Jameson void card + live ช้าง line) · `AC5-fix1-cart7-footer-back-only-mock-dark.png`. The earlier `AC3-*` / `AC4-*` / `AC5-table-closed-*` shots show the pre-fix layout.
- Found, not fixed (not in the FIX list):
  - Cart total counts void lines (cart·5 shot: ฿300 with a ฿180 void line). The CD-14 board's total sums live lines only (`Cart.dc.html` `sum = lines.filter(l => l.live)`).
  - cart·7 lines stay editable. The board sets `locked: true` for cart·7 (stepper and ✕ disabled).

### Fix round 2 — `16b7b2b8` (code fix `0bcf1331`)
Gates: `pnpm --filter @bar/mobile lint` 0 · `typecheck` 0 · `test` 0 (54 suites / 265 tests) · `export:check` 0 · `scripts/field-kit/check-bans.sh` 0.
- #R1-1 [P1] ✓ *Owner approvals* row for `7a6e680b` (`Approved-by: Metee (session)`; brief main's version + seed row, `orders.ts` / `mocks/orders.ts` add/add kept both sides).
- O5 [risk] ✓ fixed (Field chose "fix now"): `cartSummary` sums live lines only, so the cart·5 / ·9 total and the cart-bar count exclude void lines as on the CD-14 board (`0bcf1331`). Proof: `cart-board.test.ts` — red before (`Expected 240.00`, got 420.00 incl. the void line), green now; the locked cart tests stay green. Shot `AC4-fix2-cart5-total-live-lines-only-mock-dark.png` (Jameson ฿180.00 live + struck ฿120.00 void → รวม ฿180.00).
- O6 [risk] ✓ fixed (Field chose "fix now"): `editsLocked` also true for the `closed` failure, so cart·7 lines are locked like the board (`0bcf1331`). Proof: `cart-board.test.ts` — red before (`Expected true, Received false`), green now; a `rejected` 4xx still edits. Shot `AC5-fix2-cart7-lines-locked-after-taps-mock-dark.png` (+ and ✕ tapped, still 1 line ฿120.00).
- Not in the list, not fixed: Suggest #6, #7, #8 · O1–O4 (unchanged).

### Fix round 3 — `da1bc7a1` (code fix `cfc7ce1e`)
Gates: `pnpm --filter @bar/mobile lint` 0 · `typecheck` 0 · `test` 0 (54 suites / 266 tests) · `export:check` 0 · `scripts/field-kit/check-bans.sh` 0.
- #R2-1 [U1] ✓ `CartBar` takes `hasLines` (the route passes `cart.lines.length > 0`) instead of hiding on `count === 0`, so the bar stays while the cart holds any line, void lines included; the live-only total / count are unchanged (O5). Proof: `CartSheet-board.test.tsx` R2-1 case (two void lines → bar present, "ตะกร้า 0 รายการ · ฿0.00", "ลบออก" ×2) — red before (`Unable to find an element with testID: cart-bar`), green now. Device (emulator, mocks `sold_out`, dark): `AC4-fix3-all-void-cart-bar-stays-mock-dark.png` (sheet closed after the all-void send: bar "ตะกร้า 0 รายการ · ฿0.00" + "ดูตะกร้า"), `AC4-fix3-all-void-cart-reopens-mock-dark.png` (reopens to the void card).
- Not in the list, not fixed: Suggest #6, #7, #8 · O1–O4 (unchanged).
