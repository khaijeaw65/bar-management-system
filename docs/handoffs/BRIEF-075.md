# Handoff — BRIEF-075 Staff app: take order ② — send the order, retry safely, sold-out / closed / no-permission

| | |
|---|---|
| **Implementer** | methee (Claude Code, Opus 5.5) · **Brief revision** 5 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-075-mobile-order-send` (worktree `.worktrees/BRIEF-075`) |
| **Status** | BLOCKED — run proof (§7) and the screen-AC screenshots not run yet (need the Android device + dev backend over the tunnel) |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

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
**Not run** → status BLOCKED. Needs (brief §7): Android dev build over the tunnel, staff account with `orders:create`, open visit on T3:
1. Phone sends a T3 order → POS orders board shows it within ~2 s.
2. Replay the same request with curl (same body + `Idempotency-Key`, staff token) → same order id; POS shows one order.
3. Airplane mode during a send → cart locked, "ลองส่งอีกครั้ง" after reconnect → one order.
4. Mark an item sold out on the POS, send it from the phone → void line + cart·5.
5. Mocks mode (`EXPO_PUBLIC_USE_MOCKS=1`, `EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR=<kind>`) shows each error.
Screenshots dark + light to `.field-kit/proof/`.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ tests · ❌ device | `order-send.test.tsx` AC-1 · `own-order-toast.test.tsx` (3 cases) | not taken — BLOCKED |
| 2 | ✅ tests | `usePlaceOrder.test.tsx` (hook: 1 call for 3 sends; screen: "กำลังส่ง…", stepper ignored) · `cart-send.test.ts` | not taken — BLOCKED |
| 3 | ✅ tests | `order-send.test.tsx` AC-3 (same key on retry) / AC-4 (new key after removal) · `cart-send.test.ts` | not taken — BLOCKED |
| 4 | ✅ tests | `order-send.test.tsx` AC-4 ×2 | not taken — BLOCKED |
| 5 | ✅ tests | `order-send.test.tsx` AC-5 ×2 | not taken — BLOCKED |
| 6 | ✅ tests | `ItemSheet-charge.test.tsx` · `order-menu.test.tsx` (U1) | not taken — BLOCKED |
| 7 | ✅ tests | `order-leave.test.tsx` ×2 | not taken — BLOCKED |
| 8 | ❌ | gates pass; mocks return each error (`src/__tests__/mocks/orders.test.ts`); **device run proof not run** | — |
| 9 | ✅ tests | `OrderFabGate.test.tsx` ×4 (with / without / loading / error) | not taken — BLOCKED |
| 10 | ✅ tests | `order-send.test.tsx` AC-10 | not taken — BLOCKED |

## Disclosures
- **Spec vs reality gaps:** `staff-me` → UUID (above). The brief says the hook "dispatches `setKey`"; one `sendStart {key}` action does it.
- **Compromises:** adds while locked are ignored without feedback (Suggest above).
- **Callers affected:** `useMyPermissions` (new `useCanCreateOrders` beside it; existing return unchanged) — BRIEF-059 queue suites re-run green. `useQueueFilter` (initial filter from the request store) — `useQueueFilter.test.ts`, `orders*.test.tsx` green. `MenuRow` chip moved to `ToneChip` — `order-menu.test.tsx` green. `QtyStepper` new optional `isDisabled`.
- **Files outside the code map:** `src/lib/order/send-failure.ts`, `src/lib/order/send-copy.ts` (pure helpers for `usePlaceOrder` / the sheet) · `src/hooks/useOrderSent.ts` (keeps the route under 100 lines) · `src/components/order-entry/{ItemFooter,CartFooter,SendAlert,ToneChip,QtyStepper}.tsx` (splits / disabled prop) · `test/order-entry.tsx` (shared acceptance helper) · new unit tests `client-error-data.test.ts`, `lib/api/orders.test.ts`, `mocks/orders.test.ts`, `send-failure.test.ts`.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** new optional dev env key `EXPO_PUBLIC_MOCK_PLACE_ORDER_ERROR` (mocks only; not added to `.env.example`). No migrations.
