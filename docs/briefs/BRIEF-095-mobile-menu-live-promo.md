# BRIEF-095 — Staff app: take order ④ — live menu while ordering, promo labels (M6d)

| | |
|---|---|
| **Owner** | Metee · **Implementer** metee (executor agent writes code + tests; Metee reviews — DR-030 / DR-064) — Source: Field, in session, 2026-12-18 (handed back to Metee for Semester 2) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Metee decides Guard triggers inside app/mobile/** and app/frontend/** (DR-064); merge per DR-070. |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (menu·7–8, §9, §4 "Load menu" row) · split from BRIEF-076 Rev 3 (Field, 2026-12-11) · Backlog: none — DR-009 "take order S1"; DR-010 promo display |
| **Status** | Ready · **Revision** 4 — AC 5 relaxed, Metee, session, 2026-12-19 · Rev 3 — brief check gaps, Field, in session, 2026-12-14 · Rev 2: Field "ready", in session, 2026-12-14 · Dry Run (fresh subagent, BR-1…BR-9) on `main` @ `672b52c` |
| **Depends on** | BRIEF-075 merged ✅ (#211, `e51d46f`) · BRIEF-059 merged ✅ (#158, `80133f4`) · BRIEF-060 merged ✅ (#206 — `onMenuAvailabilityChanged`) · BRIEF-076 merged ✅ (#223) · **Unblocks** none |
| **Sections on** | `e2e` `ui` `runproof` |
| **UI** | screens — CD-14 rev 5 menu·7–8 (approved 2026-10-10, snapshot `docs/design/source/CD-14/`) |
| **Run with** | build: standard / high (UI `screens`) · audit: standard / medium (no hard flag) |
| **Flags** | new pattern (socket-driven refetch on a screen) — hard flags 0 |

## 1. Goal
While the waiter has the menu open, a drink the bar marks sold out turns muted (goal: about 2 s; not a gate — see Rev 4) and any cart line for it turns void before sending; promo items show their time window (CD-14 menu·7–8, DR-010 rule 12). If the socket drops, ordering still works and the waiter is told the menu may be stale.

## 2. Scope
### In
- **Live menu while the menu route is mounted** (CD-14 §9): refetch on `menu.availability_changed`, `menu.changed`, every reconnect and every 60 s; refetch stops when the route unmounts. Event payloads are refetch signals only — the list always comes from the refetch.
- **Void after refetch** — on every items update (first load included — the cart outlives the route, `cart-store.tsx:14-15`), cart lines of this visit whose item is `availableNow=false` become void through 075's `markUnavailable` with the item's `unavailableReason` (075 copy, `send-copy.ts:5-7`: `sold_out` / `out_of_stock` → "หมดแล้ว — ลบออกเพื่อส่งต่อ", `out_of_window` → "หมดเวลาโปร — ลบออกเพื่อส่งต่อ"); send disabled until removed (`canSend`, `cart.ts:65-68`).
- **Socket down > 3 s** → menu·8 notice "การเชื่อมต่อขาด" / "สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง"; rows stay tappable; notice hides on reconnect (and one refetch runs).
- **Promo labels** (DR-010, CD-14 menu·7): `isPromo` items show "โปร · ถึง {endTime}" when available, greyed "โปร · เริ่ม {startTime}" when `out_of_window` — first window only, no day suffix (G1), same rule as web `app/frontend/src/app/customer/_lib/menu.ts:22-26` (`windowNote`). Replaces 074's "ยังไม่เปิดขาย" chip for promo items; non-promo `out_of_window` rows keep it.

- **Dry Run rules (Rev 2, 2026-12-14):**
  - **Socket handlers:** add optional `onMenuChanged` to `StaffEventHandlers` and wire `MENU_CHANGED` (`contracts/src/events/menu.ts:19`) in `socket.ts:77-86`. `onMenuAvailabilityChanged` already exists (`socket.ts:24`, BRIEF-060). Make every handler in `StaffEventHandlers` optional and call each with `?.` in `wire()` (`socket.ts:21-27`), so a menu-only subscriber passes only what it uses — no no-op stubs. Subscribe through `subscribeStaffEvents()` (`socket.ts:123`); the tabs layout keeps owning connect / disconnect (`useStaffRealtime`, `(tabs)/_layout.tsx:29`) — no second socket, the route never connects.
  - **What refetches:** `menu.availability_changed` and the 60 s tick invalidate `['menu','items']`; `menu.changed` and every `onReconnect` (`socket.ts:66`, whether or not the notice showed) invalidate `['menu']` (categories + items, `useOrderMenu.ts:17-18`). AC "one refetch" counts `getMenuItems` calls.
  - **Notice = existing banner:** `useConnectionBanner()` (`hooks/useConnectionBanner.ts`, 3 s) + `<ConnectionBanner testID="menu-disconnected" body="สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง" />` (`components/ui/ConnectionBanner.tsx`), placed between the category chips and the list (`Menu.dc.html:48-52`). No icon on the shared banner: locked tests mock `lucide-react-native` with a fixed list on screens that render it (`tables-live.test.tsx:37`, `tables.test.tsx:28`, `orders-live.test.tsx:32`, `own-order-toast.test.tsx:34`, `useStaffRealtime-notices.test.tsx:30`). `useMenuLive` owns no socket-down state of its own.
  - **Mock mode:** with `EXPO_PUBLIC_USE_MOCKS=1` the socket never connects (`useStaffRealtime.ts:50-52`) — `useMenuLive` skips the subscription when `!realtimeEnabled()`; the 60 s refetch still runs; the notice is already skipped by `useConnectionBanner`. Tests that need the socket set `USE_MOCKS='0'` as `tables-live.test.tsx:83-103` and fire on `test/fakeSocket.ts` after `connectStaffSocket()`.
  - **Background refetch failure keeps the rows:** `useOrderMenu` shows the error state only when there is no data (`isError && !data` per query; today `isError` alone, `useOrderMenu.ts:29`), so a failed 60 s refetch with the network down leaves the rows and the cart usable (§1, AC 4).
  - **Void mechanics:** new `CartAction` `{ type: 'markUnavailable'; lines: UnavailableLine[] }` in `cart.ts:47-54` → the existing `markUnavailable(state, lines)` (`cart.ts:70`), with no `failure` set (reusing `sendFailed` would show the cart·5 alert, `send-copy.ts:28-38`). Lines = cart lines whose item now has `availableNow=false`, as `{ variantId: line.variantId, reason: item.unavailableReason }` (`unavailableReason` is non-null whenever `availableNow=false`, `menu-availability.ts:48-60`). Skip while `editsLocked(cart)` (`cart.ts:60-63`) — a retry carries the same cart (G3). A void line never turns live again when the item is back in stock; it is removed by hand (075 rule). The void effect re-runs when the items **or this visit's cart lines** change (an unchanged refetch keeps the same `items` reference); it matches only lines not yet void.
  - **Promo label null cases:** `promoLabel(item)` returns null unless `isPromo && windows[0]` and (`availableNow` or `unavailableReason === 'out_of_window'`). A sold-out / out-of-stock promo keeps 074's "หมด" chip. Times are always `HH:mm` (`schemas/menu.ts:20-21`) — no reformatting.
  - **Promo label form:** a sub-line under the item name with the time window — accent text when live, faint (greyed) when out of window (`Menu.dc.html:87-91`); the `Clock` icon is allowed in `MenuRow` (route tests `order-menu`, `order-send`, `order-leave` do not mock lucide).
  - **Fixtures:** do not add promo fixtures to `src/mocks/menu.ts` — `menu-fixtures.test.ts:14-15` and `order-menu.test.tsx:47-71,95,123` count and list every row. §6 tests build their items through `jest.spyOn(menuApi, 'getMenuItems')`. Mock mode therefore shows only "โปร · เริ่ม 22:00" (มาร์การิต้า โปร, `mocks/menu.ts:151-160`).
  - **Locked test change (G2):** `src/__tests__/app/order-menu.test.tsx:137` (locked by BRIEF-074 `71896ba` / BRIEF-075 `7765680`) expects "ยังไม่เปิดขาย" on มาร์การิต้า โปร (`isPromo`, `out_of_window`, 22:00–23:59) → expect "โปร · เริ่ม 22:00". Only that line; commit `Approved-by: Field (e2e-change)` + *Owner approvals* row.

### Out (do NOT build here)
- Open a free seat, join dialog, "สั่งออเดอร์" from the summary sheet → BRIEF-076.
- Live updates on any other screen (queue, tables) — 059 / 062 own those.
- Day suffix "(ศ.–ส.)" on the promo label (G1).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call / event | Permission | Body / returns |
|---|---|---|
| WS `/staff` `menu.availability_changed` · `menu.changed` | — | `MenuAvailabilityChangedPayloadSchema` · `MenuChangedPayloadSchema` (refetch signals) |
| `GET /menu/items` | `menu:read` | as BRIEF-074 — `availableNow`, `unavailableReason`, `isPromo`, `windows[] {startTime, endTime}` |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `menu.availability_changed` while ช้างดราฟต์ is in the cart and is now sold out · menu re-opened with a now sold-out line · cart locked (sending / network failure) · line added from an item sheet that was open when the item sold out | menu refetches; row muted "หมด"; cart line void "หมดแล้ว — ลบออกเพื่อส่งต่อ"; send disabled until removed · void on load · no void while locked · the added line is void |
| 2 | `menu.changed` · 60 s pass · route unmounted | one refetch each · no refetch after unmount |
| 3 | Promo window 21:00–22:00: in · out of window · promo sold out | "โปร · ถึง 22:00" · greyed "โปร · เริ่ม 21:00" · no promo label, row keeps "หมด" |
| 4 | Socket disconnected > 3 s · reconnects · 60 s refetch fails while rows are shown | menu·8 notice, rows still tappable · notice gone, one refetch · rows and cart stay (no error state) |
| 5 | Device or emulator + gates | phone or Android emulator menu open on T3 with ช้างดราฟต์ in the cart → POS marks it sold out → phone row muted and cart line void, with the POS time and the time the row changed logged (dark + light screenshots). The ~2 s figure is a goal measured on a real phone later, not a gate. Gates pass |

| AC changes, Rev 3 | Cause | Reason |
|---|---|---|
| AC 1: a line added from an open item sheet is void | the items-only trigger misses it | §1: a cart line for a sold-out drink turns void before sending |

## 4. Code map
| File | Owns |
|---|---|
| `src/lib/menu/promo-label.ts` | new — `promoLabel(item)` |
| `src/hooks/useMenuLive.ts` | new — subscription (menu events, reconnect), 60 s refetch, void effect |
| `src/lib/realtime/socket.ts` | edit — optional `onMenuChanged` + `MENU_CHANGED`; all handlers optional |
| `src/lib/order/cart.ts` | edit — `markUnavailable` action + pure line matcher |
| `src/hooks/useOrderMenu.ts` | edit — error state only without data |
| `src/lib/order/menu-list.ts` · `src/components/order-entry/MenuRow.tsx` | edit — promo label replaces the "ยังไม่เปิดขาย" chip for promo items |
| `src/components/order-entry/MenuList.tsx` | edit — menu·8 notice between chips and list |
| `src/app/order/[visitId].tsx` | edit — mount `useMenuLive` (route only composes) |
| `src/__tests__/app/order-menu.test.tsx` | `:137` only — §9 G2 |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 5 · R4 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | menu·7–8 · §9 · §4 "Load menu" row | live rules, promo label, notice copy |
| `docs/design/source/CD-14/project/Menu.dc.html` | 48-52 · 87-91 | notice placement, promo sub-line |
| `app/packages/contracts/src/events/menu.ts` | 5-25 | menu events (refetch signals) |
| `app/packages/contracts/src/schemas/menu.ts` | 6 · 18-22 · 60-70 | `UnavailableReason`, window, `isPromo` |
| `app/frontend/src/app/customer/_lib/menu.ts` | 21-31 | promo label rule (read, don't copy) |

## 5. Gates
**Setup** (a fresh worktree has nothing installed — run before the baseline, zsh-safe):
```bash
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
```
**Local gates**:
```bash
pnpm --filter @bar/mobile lint
pnpm --filter @bar/mobile typecheck
pnpm --filter @bar/mobile test
pnpm --filter @bar/mobile export:check
```
Acceptance set = §6 (074 §9 B2): written red at Step 0 and locked in `test(BRIEF-095): acceptance (red)`.

## 6. Acceptance test plan  *(e2e — component / unit acceptance set, 074 §9 B2)*
`socket.io-client` faked with `test/fakeSocket.ts` (`USE_MOCKS='0'`, `connectStaffSocket()` in the test), `getMenuItems` / `getMenuCategories` spied; fake timers for the 60 s and 3 s rules; harness `test/order-entry.tsx:42-67`.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | menu route for T3; cart has ช้างดราฟต์; next `getMenuItems` returns it `availableNow:false, unavailableReason:'sold_out'` | emit `menu.availability_changed` | one more `getMenuItems`; row muted "หมด"; cart line void "หมดแล้ว — ลบออกเพื่อส่งต่อ"; `cart-send` disabled | `src/__tests__/app/order-menu-live.test.tsx` |
| 1 | item sheet for ช้างดราฟต์ is open; next `getMenuItems` returns it sold out | emit `menu.availability_changed`, then press `item-add` | the new line is void "หมดแล้ว — ลบออกเพื่อส่งต่อ"; `cart-send` disabled | `order-menu-live.test.tsx` |
| 1 | cart has ช้างดราฟต์; route re-mounts and `getMenuItems` returns it sold out · cart in a network failure (`editsLocked`) when the event arrives | mount · emit | line void on load · line not void while locked | `order-menu-live.test.tsx` |
| 1 | cart state with 2 lines; items with one `availableNow:false` (`out_of_window`) | `cartReducer(state, { type: 'markUnavailable', lines })` | that line `unavailable: 'out_of_window'`, the other untouched, `failure` stays null | `src/__tests__/lib/order/cart-mark-unavailable.test.ts` |
| 2 | menu route mounted | emit `menu.changed` · advance 60 s · unmount, advance 60 s | 1 `getMenuItems` · 1 more · none after unmount | `src/__tests__/hooks/useMenuLive.test.tsx` |
| 3 | promo item `windows[0] 21:00–22:00`: `availableNow:true` · `availableNow:false, out_of_window` · promo `sold_out` · non-promo `out_of_window` | `promoLabel(item)` / render row | "โปร · ถึง 22:00" · "โปร · เริ่ม 21:00" · null (row "หมด") · null (row keeps "ยังไม่เปิดขาย") | `src/__tests__/lib/menu/promo-label.test.ts` · `order-menu-live.test.tsx` |
| 4 | socket connected; rows shown | disconnect, advance 3 s · reconnect · next `getMenuItems` rejects, advance 60 s | `menu-disconnected` notice shown, row press still opens the item sheet · notice gone, 1 `getMenuItems` · rows still shown, no "โหลดเมนูไม่สำเร็จ" | `order-menu-live.test.tsx` |
| 4 | `USE_MOCKS='1'` | mount, advance 3 s | no subscription, no notice; 60 s refetch still runs | `useMenuLive.test.tsx` |

## 7. Run proof
```text
Phone or Android emulator menu open on T3 with ช้างดราฟต์ in the cart → POS marks it sold out → phone row muted and cart line void; log the POS time and the time the row changed (dark + light screenshots). The ~2 s figure is a goal measured on a real phone later, not a gate. Gates pass
```
Data: `pnpm --filter backend seed:menu` (`app/backend/package.json:31`) gives ช้างดราฟต์ (`seed-menu-catalog.ts:83`) and promo "ลีโอ 4 ขวด + ถังน้ำแข็ง" 17:00–21:00 every day (`seed-menu-catalog.ts:68-72`) → "โปร · ถึง 21:00" before 21:00, "โปร · เริ่ม 17:00" after. The POS editor cannot set windows (only the `isPromo` switch, `TypeSection.tsx:65`). Screenshots dark + light (`mobile.md`), one result screenshot per screen AC (1, 3, 4), listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 menu·7–8 (`Menu.dc.html:48-52, 87-91`); notice = existing `ConnectionBanner` (warning). Day suffix out (G1).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `app/mobile/src/__tests__/app/order-menu.test.tsx` — line 137 only (G2)
- **Pre-decided:**
  - **E1** This brief exists because BRIEF-076 was split: live menu + promo labels on their own. Source: Field, in session, 2026-12-11 (076 Q-scope).
  - **E2** Acceptance set = §6, red at Step 0, locked. Source: Field, in session, 2026-12-09 (074 §9 B2).
  - **E3** No new package · promo label = web customer rule, first window only · refetch on `menu.availability_changed` + `menu.changed` + every 60 s + on reconnect. Source: Field, in session, 2026-12-14 (Dry Run Rev 2).
  - **G1** No day suffix on the promo label (web rule wins over the CD-14 "(ศ.–ส.)" string). Source: Field, in session, 2026-12-14.
  - **G2** Locked `order-menu.test.tsx:137` changes "ยังไม่เปิดขาย" → "โปร · เริ่ม 22:00", `Approved-by: Field (e2e-change)`. Source: Field, in session, 2026-12-14.
  - **G3** No void while `editsLocked(cart)`; the server re-checks on send. Source: Field, in session, 2026-12-14.
  - **E4** Step 0: `promo-label.test.ts` may be red on `Cannot find module` (new pure module); the other three test files are red on assertions. Source: Field, in session, 2026-12-14.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent (only the brief + `main` @ `672b52c`), 2026-12-14.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new `__tests__/app/order-menu-live.test.tsx`, `__tests__/hooks/useMenuLive.test.tsx`, `__tests__/lib/menu/promo-label.test.ts`, `__tests__/lib/order/cart-mark-unavailable.test.ts` | harness `test/order-entry.tsx:42-67`, `test/fakeSocket.ts` ✓ · `USE_MOCKS='0'` precedent `tables-live.test.tsx:83-103` · `cart-send` `CartFooter.tsx:40` ✓ | AC 3 values vs §6 → AC 3 fixed · no per-screen socket hook → *Dry Run rules* socket handlers · fixtures via spies → *Fixtures* |
| 1 | new `lib/menu/promo-label.ts` | `MenuItem` `schemas/menu.ts:54-73` ✓ · times `HH:mm` `:20-21`, server trims `menu-catalog.service.ts:170-171` ✓ | day suffix → G1 · sold-out promo → *Promo label null cases* |
| 2 | new `hooks/useMenuLive.ts` · `lib/realtime/socket.ts:20-28, 77-86` | `MENU_CHANGED` `events/menu.ts:19` ✓, emitted `menu-write.service.ts:211` ✓ · `onMenuAvailabilityChanged` `socket.ts:24` ✓ · `onReconnect` `:27, :66` ✓ | required handlers → all optional · duplicate banner logic → *Notice = existing banner* · mock mode → *Mock mode* · refetch target / reconnect → *What refetches* |
| 3 | `app/order/[visitId].tsx:23-37` (63 lines) · `MenuList.tsx:62-113` (115) · `MenuRow.tsx:16-38` · `lib/order/menu-list.ts:36-39` · `lib/order/cart.ts:47-54` · `hooks/useOrderMenu.ts:29` | `markUnavailable` `cart.ts:70` (pure, not an action) · `voidLineLabel` `send-copy.ts:5-7` ✓ · `canSend` `cart.ts:65-68` ✓ · size limits OK | no dispatchable action → *Void mechanics* + code map · locked `order-menu.test.tsx:137` → G2 · refetch error hides rows → *Background refetch failure* · void timing / lock → G3 + *Void mechanics* |
| 4 | run proof | socket URL from `EXPO_PUBLIC_API_URL` (`socket.ts:37-43`), native client allowed (`staff-origin.ts:11`) ✓ BR-7 · POS sold-out emits `sold-out.service.ts:160` ✓ | promo window not editable in POS → §7 data from `seed:menu` |

**Builder's choice**
| Item | Bound |
|---|---|
| `useMenuLive` timer handling | inside `src/hooks/useMenuLive.ts`; 60 s fixed, no new setting; the 3 s rule stays in `useConnectionBanner` |
| Where the void effect sits | inside `useMenuLive` or a new hook under `src/hooks/`; matching in a pure function in `src/lib/order/cart.ts`; the route only mounts it |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:53-56` | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | 075 `e51d46f`, 059 `80133f4`, 060, 076 `27c98f5` merged · open `app/mobile` branches `feat/BRIEF-077-mobile-slip-verify`, `feat/BRIEF-065-*` touch none of these files | pass |
| C | Design snapshot approved; tokens/font match *(ui)* | CD-14 rev 5 snapshot `docs/design/source/CD-14/` (approved 2026-10-10); notice uses the existing warning banner, no new token | pass |
| D | Run proof feasible *(runproof · ui)* | POS sold-out + phone; promo data from `seed:menu` | pass |
| E | Every Read list section exists and names the exact rows | `events/menu.ts` 5-25 · `schemas/menu.ts` 6, 18-22, 60-70 (`isPromo` :63, `windows` :68) · `customer/_lib/menu.ts` 21-31 · `Menu.dc.html` 48-52, 87-91 | pass |

Reviewed: subagent · standard · BR gaps 19 found · 19 closed (4 by Field: G1–G3, E3) · 2026-12-14
Outside this brief: `docs/rules/mobile.md` *Real-time* names `lib/socket.ts`; the file is `src/lib/realtime/socket.ts` (protected rule file — Field).

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Baseline gates green · write §6 tests, run red, commit `test(BRIEF-095): acceptance (red)` | red + locked | — |
| 1 | `lib/menu/promo-label.ts` | unit green | 3 |
| 2 | `cart.ts` `markUnavailable` action + line matcher | unit green | 1 |
| 3 | `socket.ts` optional handlers + `onMenuChanged`; `hooks/useMenuLive.ts` (events, reconnect, 60 s, void effect, mock-mode skip) | hook test green | 1, 2 |
| 4 | `useOrderMenu` error-only-without-data; menu route mounts `useMenuLive`; `MenuList` notice; `MenuRow` / `menu-list.ts` promo label; `order-menu.test.tsx:137` (G2, own commit with the trailer) | component green | 1, 3, 4 |
| 5 | Run proof (POS marks sold out while the phone menu is open) + screenshots | all gates green | all |

## Open questions (Field decides on this brief)
- none

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial Draft (Cowork) — split from BRIEF-076 Rev 3 (old AC 6–7, live menu + promo labels; Field Q-scope). `out_of_stock` copy added (BRIEF-090). Dry Run deferred until 075 merges. |
| 1 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 1 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
| 1 | 2026-12-14 | Implementer methee → kj; Field decides every Guard trigger (Source: Field, in session). No scope / AC change. Dry Run still due before Ready (075 merged #211). |
| 2 | 2026-12-14 | Dry Run (fresh subagent, `main` @ `672b52c`): 19 gaps closed — AC 3 times fixed; socket handlers optional + `onMenuChanged`; notice reuses `useConnectionBanner` / `ConnectionBanner`; mock-mode skip; refetch targets + reconnect; background-refetch error keeps rows (`useOrderMenu`); `markUnavailable` action; promo label null cases + form; fixtures via spies; code map + Read list extended; run-proof data from `seed:menu`; gates one per line. Field: G1 no day suffix, G2 unlock `order-menu.test.tsx:137`, G3 no void while locked, E3 pending items confirmed. |
| 2 | 2026-12-14 | **Ready** — Field "ready", in session. |
| 3 | 2026-12-14 | Brief check gaps (3): §5 Setup; void effect also on cart-line changes (AC 1, §6 row); E4 import-error red. Source: Field, session, 2026-12-14. |
| 3 | 2026-12-18 | Owner + implementer back to Metee (Field, in session — Semester 2 split); DR-064 / DR-070 apply. No scope / AC change. |
| 4 | 2026-12-19 | AC 5 relaxed: emulator run proof accepted, ~2 s no longer a gate (emulator measured 3–7 s; real-phone timing is a later follow-up). Source: Metee, session, 2026-12-19 (audit round 1). |
