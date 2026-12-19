# Handoff — BRIEF-095 Staff app: live menu while ordering, promo labels

| | |
|---|---|
| **Implementer** | methee (Claude Code, executor agent) · **Brief revision** 4 · **Date** 2026-12-19 |
| **Branch** | `feat/BRIEF-095-mobile-menu-live-promo` (worktree `.worktrees/BRIEF-095`) |
| **Status** | Implemented — awaiting audit (re-audit after fix round 1; CI `lock` red until Field decides finding 2) |

**Work commit:** `e1fb9329` (audited S, branch head before this fix round) · **CI run:** [50448810769](https://github.com/khaijeaw65/bar-management-system/actions/runs/50448810769) — `checks` success · `lock` failure (commit `1e4c59d`, finding 2) · `ci` failure

## Gates
Re-run after merging `origin/main` (merge commit `baef84c5`), from `.worktrees/BRIEF-095`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `pnpm --filter @bar/mobile lint` (`expo lint --no-cache`) | 0 | clean. A cached run reported 28 stale `import/no-unresolved` on `@bar/contracts` in the fresh worktree; `--no-cache` after building contracts is clean |
| Typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean (needs `pnpm --filter @bar/contracts build` first in a fresh worktree) |
| Unit | `pnpm --filter @bar/mobile test` | 0 | 74 suites, 342 passed. One earlier full run failed `tables.test.tsx` AC-2 skeleton (timing under load); passes alone and in the next full run |
| Export | `pnpm --filter @bar/mobile export:check` | 0 | Android export ok |

## Acceptance lock
Lock commit `7d562c97` (`test(BRIEF-095): acceptance (red)`). One later e2e change: `a3499999`, `Approved-by: Field (e2e-change)` (G2, `order-menu.test.tsx:137`). CI run on the lock commit: not recorded by the first session.

Step 0 red output, reproduced in fix round 1 by extracting the tree of `7d562c97` and running the four locked suites (`jest --silent`; `Tests: 9 failed, 9 total`, `Test Suites: 4 failed`). Three of the four fail on an assertion about the new behaviour; `promo-label.test.ts` fails on the missing module, which brief §9 E4 allows for that one file:
```text
promo-label.test.ts            Cannot find module '../../../lib/menu/promo-label'          (E4: module does not exist yet)
cart-mark-unavailable.test.ts  voids only the matching line and records no send failure
                               expect(received).toMatchObject(expected) — Received has value: undefined
useMenuLive.test.tsx           AC 2: menu.changed, each reconnect and each 60 s refetch once…  Expected: 2  Received: 1
                               AC 4: mock mode → no subscription and no notice; the 60 s refetch still runs  Expected: 2  Received: 1
order-menu-live.test.tsx       AC 1 (×4): Unable to find an element with text: หมด
                               AC 3: Unable to find an element with text: โปร · ถึง 22:00
                               AC 4: Unable to find an element with testID: menu-disconnected
```
Names used (never guessed): `MenuItem.unavailableReason` / `windows` / `isPromo` → `app/packages/contracts/src/schemas/menu.ts:63-68` · `onMenuAvailabilityChanged` / `onMenuChanged` / `onReconnect` → `app/mobile/src/lib/realtime/socket.ts:26-31` · `markUnavailable` action → `app/mobile/src/lib/order/cart.ts:54, 71` · 3 s banner delay `DISCONNECT_BANNER_MS` → `app/mobile/src/hooks/useConnectionBanner.ts:6`.

## Owner approvals
| Trailer | Commit | What the owner OK'd | Date | Lesson |
|---|---|---|---|---|
| Field (session) | `d18f58b3` | brief owner + implementer back to Metee for Semester 2 (brief header + changelog); commit reworded to carry the trailer, branch force-pushed per Field | 2026-12-18 (change) · 2026-12-19 (trailer) | — |
| Metee (session) | `c4c9c0f0` | brief Status row Revision 4 (audit round 2 #5); handoff header and approval row follow | 2026-12-19 | `BRIEF-095-L-2` |
| Metee (session) | `7f7fc617` | AC 5 relaxed in the brief (Rev 4): emulator run proof accepted, ~2 s is a goal not a gate (§3 AC 5, §7, changelog) | 2026-12-19 | `BRIEF-095-L-3` |
| Field (e2e-change) | `a3499999` | promo row shows its start time, not the not-on-sale chip (G2) | 2026-12-14 (commit date; approved in the earlier session) | `BRIEF-095-L-1` |

## Pre-handoff review
fresh subagent · standard · 0 Must fixed · 1 Suggest open (`cart.ts` 197 lines, already 184 on `main`) · 1 Suggest fixed (WHY comment at `cart.ts:87`) · 2026-12-19

## Brief check
pass · 2026-12-14 — the brief's own §10 Dry Run (subagent, 19 findings, all closed in Rev 3). The executor's §1b check was not recorded by the first build session and was not re-run in this fix round. Gate baseline on `main` @ `820726f3`: green (merged into the branch at `baef84c5`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| `useMenuLive` timer handling | 60 s `setInterval` that invalidates `['menu','items']`, cleared in the effect cleanup (`useMenuLive.ts:22, 31-34`); the 3 s rule stays in `useConnectionBanner.ts:6` | fixed 60 s, no new setting, all inside `src/hooks/useMenuLive.ts` |
| Where the void effect sits | inside `useMenuLive` (`useMenuLive.ts:38-44`), dispatching `markUnavailable`; matcher is the pure `unavailableCartLines` in `cart.ts:83-91` | brief allowed either place; one hook keeps the route to a single mount call |

## Questions the brief did not answer
none

## Read beyond the Read list
`src/components/order-entry/OrderHeader.tsx` and `src/app/(tabs)/_layout.tsx` — to copy the `typeof color === 'string' ? color : undefined` pattern for `useCSSVariable` instead of inventing a fallback.

## Disclosures
- **Spec vs reality gaps:** `docs/rules/mobile.md` *Real-time* names `lib/socket.ts`; the file is `src/lib/realtime/socket.ts` (already noted in brief §10, protected rule file — Field).
- **Compromises:** the run proof was on an Android emulator, not a real phone, so AC 5 (~2 s) is not shown (see Run proof).
- **Callers affected:** `cartReducer` gained a `markUnavailable` action and `cart.ts` is 197 lines (184 on `main`); cart and order-entry suites re-run, all green (74 suites, 342 tests).
- **Files outside the code map:** see the section below.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** none.

## Files outside the code map
Test files and `test/menu-live.ts` (acceptance set, §6) · `src/components/order-entry/PromoLine.tsx` (extracted so `MenuRow.tsx` stays ≤ 150 lines). `src/lib/order/cart.ts` is 197 lines (184 on `main` before this brief). Not re-checked against `mobile.md` beyond that.

## Run proof
Android emulator `Medium_Phone_API_36.1` (not a real phone), dev client against branch `f536cd7f`, backend on a throwaway Postgres (port 5433, `seed:menu` + `seed:venue`), ngrok tunnel, web POS on `localhost:3010` as the Demo owner account. Not run on a real device — accepted by AC 5 Rev 4.

| Step (brief §7) | Result |
|---|---|
| Seed menu, phone menu open on T3 with ช้างดราฟต์ in the cart | done — cart bar "ตะกร้า 1 รายการ · ฿120.00", badge 1 on the row |
| POS marks ช้างดราฟต์ sold out → phone row muted and cart line void (AC 5 Rev 4: log both times; ~2 s is not a gate) | done — run 1 (with a 1-frame/s capture loop running): POS 12:16:27.6, app refetched 12:16:37, row muted by 12:17:02 (~35 s). Run 2 (light measurement): POS 12:19:35.6, app refetch 12:19:36 (≤ 1 s), row still normal at +3.2 s, muted at +6.6 s. Cart bar shows "0 รายการ · ฿0.00" after the update. Row muted and cart line void in both runs; both times logged. The ~2 s goal is not met on the emulator (3–7 s) and is left to a later real-phone measurement |
| Promo label before / after its window | done — out-of-window "โปร · เริ่ม 17:00" / "โปร · เริ่ม 22:00" at 12:00, then in-window "โปร · ถึง 21:00" (full-colour row) after I widened the first window to 11:00–21:00 directly in the throwaway proof DB (not shared data), picked up by the 60 s refetch |
| Cart void copy "หมดแล้ว — ลบออกเพื่อส่งต่อ" on the cart line | done — cart panel shows the red void line, price struck through, "ลบออก" button, send-order button disabled (dark + light) |
| Socket-down notice after > 3 s (AC4) | done — Wi-Fi + data off 12 s: banner "การเชื่อมต่อขาด …" shown; network restored: banner gone, menu refetched (200/304 at 12:22:48) |
| Screenshots dark + light, one per screen AC | AC1 dark + light, AC4 light, AC3 out-of-window dark, AC3 in-window light (`.field-kit/proof/`); in-window dark capture taken but not reviewed |

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | yes for behaviour (row muted "หมด", cart 0, void copy + disabled send); timing 3–7 s (light run) / ~35 s (loaded run), see AC5 | tests + run proof above | `AC1-before-soldout-dark.png`, `AC1-t+9s-row-muted-dark.png`, `AC1-t+35s-row-muted-cart-0-dark.png`, `AC1-cart-void-copy-dark.png`, `AC1-cart-void-copy-light.png`, `AC1-row-muted-light.png` |
| 2 | unit only (60 s refetch seen in the tunnel log: 304 every ~60 s while the route was open); unmount case not run | `useMenuLive.test.tsx` | n/a |
| 3 | yes — both labels seen on device | `promo-label.test.ts` + run proof | `AC3-menu-promo-outwindow-dark.png`, `AC3-menu-promo-inwindow-light.png` |
| 4 | yes — banner after > 3 s offline, cleared on reconnect with a refetch | `order-menu-live.test.tsx` + run proof | `AC4-socket-down-banner-light.png`, `AC4-reconnected-light.png` |
| 5 | ✅ under Rev 4 — emulator run, POS and row-change times logged, dark + light screenshots; ~2 s goal not met on the emulator (3–7 s), real-phone timing is a follow-up | run proof above | `AC1-*`, `AC3-*`, `AC4-*` (see AC 1, 3, 4) |

Environment notes: `adb input tap` did not open menu rows in the emulator (a hand tap did), so the cart step was done by the owner by hand. The proof stack (throwaway Postgres 5433, API, ngrok, Metro, web) was started from this session and is stopped at the end.

### Fix round 1 — S `7f7fc617`
- Implementer: methee (Claude Code)
- `#1 [T2] ✓` Step 0 red excerpt and *Names used* added to *Acceptance lock*; reproduced from a scratch extract of `7d562c97` (4 suites red, 9 tests failing)
- `#2 [P1] — not done` — Field's decision (clear commit `1e4c59d` for CI `lock`); not a code or handoff change, so left to Field. `FIELD REVIEW NEEDED`
- `#3 [D2] ✓` *Brief check* dated, `a3499999` row has a date and `BRIEF-095-L-1` (`check-handoff.sh BRIEF-095` re-run, see below)
- `#4 [D2] ✓` *Work commit* / *CI run*, *Builder's choices*, *Questions*, *Read beyond*, *Disclosures* added
- AC 5: Metee chose "change AC 5" in session (2026-12-19); brief Rev 4, `Approved-by: Metee (session)`; Status Implemented — awaiting re-audit
- Found, not fixed (outside the FIX list): none
- Gates re-run: no code changed in this round; the four locked suites run at the lock tree only
- Lessons: `BRIEF-095-L-1` (G2 e2e-change) · `BRIEF-095-L-2` (handoff gaps, #1/#3/#4) · `BRIEF-095-L-3` (AC 5 timing gate)

### Fix round 2 — S pending (this commit)
- Implementer: methee (Claude Code)
- `#5 [D2] ✓` brief Status row Revision 4 (committed with `Approved-by: Metee (session)`); handoff *Brief revision* 4; Metee approval row names `7f7fc617`
- `#2 [P1] — not done` — Field's decision on commit `1e4c59d`, unchanged. `FIELD REVIEW NEEDED`
- Found, not fixed (outside the FIX list): none · audit outside-checklist #4 (`check-handoff.sh` on bash 3.2) is Field's
- Gates re-run: none — docs only, no file under `app/**` changed
- Lessons: `BRIEF-095-L-2` (handoff header out of step with brief revision)

### Branch history note — 2026-12-19
Field (in session) had commit `1e4c59d` reworded to carry `Approved-by: Field (session)` and the branch force-pushed (`d71f17de` → `c4c9c0f0`; backup `backup/BRIEF-095-pre-reword`, local only). Tree identical; only commit SHAs from `1e4c59d` on changed (it is now `d18f58b3`). SHAs above were mapped to the new ones; `7d562c97` (lock) and `a3499999` (e2e-change) are unchanged. The CI run linked under *Work commit* ran on the old SHAs.

### Fix round 3 — S pending (this commit)
- Implementer: methee (Claude Code)
- `#2 [P1] ✓` *Owner approvals* has a row for every `Approved-by:` commit after the seed: `d18f58b3` (Field), `c4c9c0f0` (Metee), `7f7fc617` (Metee), `a3499999` (Field e2e-change)
- Found, not fixed (outside the FIX list): audit Suggest #6 — *Work commit* / *Status* still carry the old CI run and the "lock red" remark; to be updated when *Work commit* is appended for H
- Gates re-run: none — handoff only, no file under `app/**` changed
- Lessons: `BRIEF-095-L-2` (approval rows missing for brief edits)
