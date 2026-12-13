# BRIEF-095 — Staff app: take order ④ — live menu while ordering, promo labels (M6d)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (<tool>, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Decisions** | Field wrote the brief and first design · from Ready, Metee decides everything on this brief inside `app/mobile/**` / `app/frontend/**` — dependencies, design, scope / AC, brief edits, locked-e2e changes — with `Approved-by: Metee (session \| e2e-change \| decision)` and an *Owner approvals* row (DR-064) · Field keeps backend, contracts, schema, server-side auth / payment, architecture, FRD scope and the merge |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (menu·7–8, §9, §4 "Load menu" row) · split from BRIEF-076 Rev 3 (Field, 2026-12-11) · Backlog: none — DR-009 "take order S1"; DR-010 promo display |
| **Status** | Draft · **Revision** 1 |
| **Depends on** | **BRIEF-075 merged** (`markUnavailable`, void-line copy) · **BRIEF-059 merged** (staff socket module) — lands before 074 · **Unblocks** none |
| **Sections on** | `e2e` `ui` `runproof` |
| **UI** | screens — CD-14 rev 5 menu·7–8 (approved 2026-10-10, snapshot `docs/design/source/CD-14/`) |
| **Run with** | build: standard / high (UI `screens`) · audit: standard / medium (no hard flag) |
| **Flags** | new pattern (socket-driven refetch on a screen) — hard flags 0 |

## 1. Goal
While the waiter has the menu open, a drink the bar marks sold out turns muted within ~2 s and any cart line for it turns void before sending; promo items show their time window (CD-14 menu·7–8, DR-010 rule 12). If the socket drops, ordering still works and the waiter is told the menu may be stale.

## 2. Scope
### In
- **Live menu while the menu route is mounted** (CD-14 §9): refetch `GET /menu/items` on `menu.availability_changed` and `menu.changed` (BRIEF-059 socket module — no second socket; optional handlers `onMenuAvailabilityChanged` (added by BRIEF-060 if merged first) and `onMenuChanged` in `src/lib/realtime/socket.ts`, BRIEF-060 §9 H7) and every 60 s; refetch stops when the route unmounts. Event payloads are refetch signals only — the list always comes from the refetch.
- **Void after refetch** — cart lines (this visit) whose item is now `availableNow=false` become void through 075's `markUnavailable` with the item's `unavailableReason` (same copy as 075: `sold_out` / `out_of_stock` → "หมดแล้ว — ลบออกเพื่อส่งต่อ", `out_of_window` → "หมดเวลาโปร — ลบออกเพื่อส่งต่อ"); send disabled until removed (075 rule).
- **Socket down > 3 s** → menu·8 notice "การเชื่อมต่อขาด" / "สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง"; rows stay tappable; notice hides on reconnect (and one refetch runs).
- **Promo labels** (DR-010, CD-14 menu·7): `isPromo` items show "โปร · ถึง {endTime}" when available, greyed "โปร · เริ่ม {startTime}" when `out_of_window` — first window only, same rule as web `app/frontend/src/app/customer/_lib/menu.ts:22-26` (`windowNote`). Replaces 074's "ยังไม่เปิดขาย" chip for promo items; non-promo `out_of_window` rows keep 074's chip.

### Out (do NOT build here)
- Open a free seat, join dialog, "สั่งออเดอร์" from the summary sheet → BRIEF-076.
- Live updates on any other screen (queue, tables) — 059 / 062 own those.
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
| 1 | `menu.availability_changed` while ช้างดราฟต์ is in the cart and is now sold out | menu refetches; row muted "หมด"; cart line void "หมดแล้ว — ลบออกเพื่อส่งต่อ"; send disabled until removed |
| 2 | `menu.changed` · 60 s pass · route unmounted | one refetch each · no refetch after unmount |
| 3 | Promo item in / out of its window | "โปร · ถึง 21:00" / greyed "โปร · เริ่ม 22:00" |
| 4 | Socket disconnected > 3 s · reconnects | menu·8 notice, rows still tappable · notice gone, one refetch |
| 5 | Real device + gates | phone menu open on T3 with ช้างดราฟต์ in the cart → POS marks it sold out → phone row muted and cart line void within ~2 s (screen recording). Gates pass |

## 4. Code map
| File | Owns |
|---|---|
| `src/lib/menu/promo-label.ts` | new — `promoLabel(item)` |
| `src/hooks/useMenuLive.ts` | new — event + 60 s refetch, socket-down state |
| `src/components/order-entry/MenuList.tsx` | edit — promo label, menu·8 notice |
| `src/app/order/[visitId].tsx` | edit — mount `useMenuLive`, void after refetch |
| `src/lib/realtime/socket.ts` | edit — optional `onMenuChanged` (+ `onMenuAvailabilityChanged` unless BRIEF-060 added it) |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 5 · R4 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | menu·7–8 · §9 · §4 "Load menu" row | live rules, promo label, notice copy |
| `app/packages/contracts/src/events/menu.ts` | 5-25 | menu events (refetch signals) |
| `app/packages/contracts/src/schemas/menu.ts` | 6 · 18-22 · 60-70 | `UnavailableReason`, window, `isPromo` |
| `app/frontend/src/app/customer/_lib/menu.ts` | 21-31 | promo label rule (read, don't copy) |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Acceptance set = §6 (074 §9 B2): written red at Step 0 and locked in `test(BRIEF-095): acceptance (red)`.

## 6. Acceptance test plan  *(e2e — component / unit acceptance set, 074 §9 B2)*
Socket module and API module mocked; fake timers for the 60 s and 3 s rules.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | menu route for T3; cart has ช้างดราฟต์; refetch mock returns it `availableNow:false, unavailableReason:'sold_out'` | emit `menu.availability_changed` | one `GET /menu/items`; row muted "หมด"; cart line void with "หมดแล้ว — ลบออกเพื่อส่งต่อ"; send disabled | `src/__tests__/app/order-menu-live.test.tsx` |
| 2 | menu route mounted | emit `menu.changed` · advance 60 s · unmount, advance 60 s | 1 refetch · 1 more · none after unmount | `src/__tests__/hooks/useMenuLive.test.tsx` |
| 3 | promo item `windows[0] 21:00–22:00`: `availableNow:true` · `availableNow:false, out_of_window` · non-promo `out_of_window` | `promoLabel(item)` / render row | "โปร · ถึง 22:00" · "โปร · เริ่ม 21:00" · null (row keeps "ยังไม่เปิดขาย") | `src/__tests__/lib/menu/promo-label.test.ts` |
| 4 | socket mock connected | disconnect, advance 3 s · reconnect | notice text shown, row press still opens the item sheet · notice gone, 1 refetch | `src/__tests__/app/order-menu-live.test.tsx` |

## 7. Run proof
```text
Phone menu open on T3 with ช้างดราฟต์ in the cart → POS marks it sold out → phone row muted and cart line void within ~2 s (screen recording). Gates pass
```
Data: one promo item in the dev DB whose window is visible during the run (executor sets it in the POS menu editor and names it in the handoff). Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 menu·7–8; HeroUI Native alert for the notice.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none`
- **Pre-decided:**
  - **E1** This brief exists because BRIEF-076 was split: live menu + promo labels on their own. Source: Field, in session, 2026-12-11 (076 Q-scope).
  - **E2** Acceptance set = §6, red at Step 0, locked. Source: Field, in session, 2026-12-09 (074 §9 B2).
  - Pending Field OK at Ready (Cowork Draft, carried from 076 Rev 3): no new package · promo label = web customer rule (first window only) · refetch on both menu events + 60 s.

## 10. Dry Run — walk the build steps (before Ready)
**Walk after BRIEF-075 merges** — step 2 calls 075's `markUnavailable` and step 3 edits 074's `MenuList`. A **fresh agent with only this brief and the repo** walks §11 (workflow §3.2).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | | | |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |

**Builder's choice**
| Item | Bound |
|---|---|
| `useMenuLive` interval / disconnect timer handling | inside `src/hooks/`, 60 s and 3 s fixed, no new setting |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:45-48` | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | 075 not merged · `[visitId].tsx` also edited by 076 → run after 076 merges or reconcile by hand | **open — Draft until 075 merges** |
| C | Design snapshot approved; tokens/font match *(ui)* | CD-14 snapshot | re-check at walk |
| D | Run proof feasible *(runproof · ui)* | — | feasible — POS + phone; promo item set by the executor |
| E | Every Read list section exists and names the exact rows | `contracts/src/events/menu.ts:5-25` · `schemas/menu.ts:6,20-21,63,68` · `customer/_lib/menu.ts:21-31` (checked 2026-12-11) | exist |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Confirm 075 + 059 merged; name 059's socket hook · write §6 tests, run red, commit `test(BRIEF-095): acceptance (red)` | red + locked | — |
| 1 | `lib/menu/promo-label.ts` | unit green | 3 |
| 2 | `hooks/useMenuLive.ts` (events, 60 s, socket-down) | hook test green | 2, 4 |
| 3 | Menu route: mount hook, void after refetch, notice, promo label in rows | component green | 1, 3, 4 |
| 4 | Run proof (POS marks sold out while the phone menu is open) | all gates green | all |

## Open questions (Metee decides on this brief — DR-064; Field items: backend / contracts / schema / FRD scope)
- none

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial Draft (Cowork) — split from BRIEF-076 Rev 3 (old AC 6–7, live menu + promo labels; Field Q-scope). `out_of_stock` copy added (BRIEF-090). Dry Run deferred until 075 merges. |
| 1 | 2026-12-12 | Decisions row: in-design deviations delegated to Metee (DR-057). No scope / AC change. |
| 1 | 2026-12-13 | Decisions row: Metee owns this brief from Ready (DR-064, replaces DR-057). No scope / AC change. |
