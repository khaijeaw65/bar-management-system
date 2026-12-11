# BRIEF-076 — Staff app: take order ③ — open a free seat, order from the table sheet, live menu (M6c)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (Metee, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (J2, seat-sheet·1–3, menu·7–8, §9) + `CD-08-handoff.md` R8 · see BRIEF-074 Q1 · Backlog: none — DR-009 "take order S1"; DR-010 promo display |
| **Status** | Draft · **Revision** 3 |
| **Depends on** | **BRIEF-075 merged** (send + void lines) · **BRIEF-062 merged** (table summary sheet) · BRIEF-059 (socket) — none merged · BRIEF-011 merged ✅ (open / attach API) · **Unblocks** none |
| **Sections on** | `ui` `runproof` |
| **Flags** | concurrency/tx (first-write-wins open / attach) — hard flags 1 · scope: 2 flows (open a seat + live menu) |

## 1. Goal
A waiter can start a new table from the phone ("เปิดโต๊ะและสั่ง"), never joins someone else's table by accident (confirm dialog when the POS opened it a second earlier), can start an order straight from the table sheet, and sees sold-out / promo changes while the menu is open (CD-14 J2, menu·7–8).

## 2. Scope
### In
- **Free seat** (seat sheet, BRIEF-074) with `visits:open`: tile "เปิดโต๊ะและสั่ง" → `POST /visits { tableSeatId, via: 'app' }`; tile spinner "กำลังเปิด…", other seats disabled (J2·3).
  - `201 attached:false` → menu for the new visit + Toast "เปิดโต๊ะ {seat} แล้ว" / "เลือกเมนูเพื่อเริ่มสั่งได้เลย" (J2·4a).
  - `200 attached:true` → **confirm dialog first, never join silently** (CD-14 §9): "{seat} เพิ่งถูกเปิดไปแล้ว" · เปิดโดย `openedBy.displayName` · เวลา `openedAt` (HH:MM) · แขก `guestLabel` · body "ถ้าเป็นลูกค้ากลุ่มเดียวกัน…" · "สั่งเข้าโต๊ะเดิม (กลุ่ม{guestLabel})" (no "(กลุ่ม…)" when `guestLabel` is null) → menu + info Toast "สั่งเข้าโต๊ะ {seat} ของกลุ่ม…" / "ออเดอร์จะเข้าบิลเดียวกัน" · "เลือกโต๊ะอื่น" → back to the sheet, tables refetched (J2·4b–5b).
  - network → error Toast, stay on the sheet (retry is safe: attach creates nothing) · `403` → lock free tiles + Toast, refetch `/me/permissions`.
  - Without `visits:open` → BRIEF-074 behaviour (locked "ให้ POS เปิด" + seat-sheet·3 notice).
- **Table summary sheet** (BRIEF-062): primary "สั่งออเดอร์" → `order/{visitId}` (seat known, no seat sheet); hidden without `orders:create` (CD-08 R8, CD-14 R7).
- **Live menu while the menu route is open** (CD-14 §9, DR-010 rule 12): refetch menu items on `menu.availability_changed` and `menu.changed` (BRIEF-059 socket module — no second socket) and every 60 s; after each refetch, cart lines whose item is now `availableNow=false` become void with the BRIEF-075 copy (one function, reused). Socket down → menu·8 notice "การเชื่อมต่อขาด" / "สถานะเมนูอาจไม่ล่าสุด — ยังสั่งได้ ระบบตรวจของหมด / โปรหมดเวลาอีกครั้งตอนส่ง" (ordering stays allowed; the server re-checks on send).
- **Promo labels** (DR-010, CD-14 menu·7): `isPromo` items show "โปร · ถึง {endTime}" when available, "โปร · เริ่ม {startTime}" when `out_of_window` (first window; same rule as web `app/frontend/src/app/customer/_lib/menu.ts:22-26`). Replaces 074's "ยังไม่เปิดขาย" for promo items.

### Out (do NOT build here)
- Guest label entry when opening (POS / QR set it) · regenerate / show QR · close table (POS only, DR-009).
- Push notifications (BRIEF-065) · slip verify (BRIEF-077).
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call / event | Permission | Body / returns |
|---|---|---|
| `POST /visits` | `visits:open` | `OpenVisitRequest { tableSeatId, via: 'app' }` → `201 / 200 OpenVisitResponse { visit, attached }`; `visit.openedBy` nullable |
| WS `/staff` `menu.availability_changed` · `menu.changed` | — | `MenuAvailabilityChangedPayloadSchema` · `MenuChangedPayloadSchema` (used only as "refetch" signals) |
| `GET /menu/items` | `menu:read` | as BRIEF-074 |
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Free C3 tapped, server answers `201 attached:false` | exactly one `POST /visits` with `via:'app'`; menu "สั่งออเดอร์ — C3" + success Toast; other tiles disabled while pending |
| 2 | Server answers `200 attached:true` | dialog shows opener, HH:MM and guest label; menu **not** opened yet; "สั่งเข้าโต๊ะเดิม" → menu + info Toast; "เลือกโต๊ะอื่น" → sheet with C3 seated, no further request except `GET /tables` |
| 3 | `guestLabel` null / `openedBy` null | button reads "สั่งเข้าโต๊ะเดิม"; dialog leaves out the missing row (no "null", no empty label) |
| 4 | No `visits:open` · `POST` returns 403 | free tiles locked + notice · lock + Toast + permissions refetch |
| 5 | Table summary sheet for T3 with / without `orders:create` | "สั่งออเดอร์" opens the T3 menu directly / is hidden |
| 6 | `menu.availability_changed` while ช้างดราฟต์ is in the cart and is now sold out | menu refetches; row muted "หมด"; cart line void "หมดแล้ว — ลบออกเพื่อส่งต่อ"; send disabled until removed |
| 7 | Promo item in / out of its window · socket disconnected > 3 s | "โปร · ถึง 21:00" / greyed "โปร · เริ่ม 22:00" · menu·8 notice, rows still tappable |
| 8 | Real device + gates | POS and phone open the same free seat within 1 s → one visit; the loser's phone shows the dialog (screen recording). Gates pass; mocks can return 201 / 200 |

## 4. Code map
| File | Owns |
|---|---|
| `src/components/order-entry/SeatSheet.tsx` | edit |
| `src/components/order-entry/JoinDialog.tsx` | — |
| `src/lib/api/visits.ts` | — |
| BRIEF-062 table summary sheet (edit) | — |
| `src/app/order/[visitId].tsx` | edit |
| `src/hooks/useMenuLive.ts` | — |
| `src/components/order-entry/MenuList.tsx` | edit |
| `src/lib/menu/promo-label.ts` | — |
| `src/lib/order/cart.ts` | edit |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 6 · R5, R6 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | J2 · seat-sheet·1–3 · menu·7–8 · §9 | open / join dialog, live menu, promo labels |
| `docs/design/CD-08-handoff.md` | R8 | "สั่งออเดอร์" on the table summary sheet |
| `app/packages/contracts/src/schemas/visits.ts` | 54-74 · 85-105 | `Visit.openedBy`, `OpenVisitRequest/Response` |
| `app/packages/contracts/src/events/menu.ts` | 5-25 | menu events (refetch signals) |
| `app/frontend/src/app/customer/_lib/menu.ts` | 22-26 | promo label rule (read, don't copy) |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Unit / component tests the executor writes (no mobile e2e harness — `e2e` stays off, see Q-lock):
| ACs | Kind | File (expected) |
|---|---|---|
| 7 | unit (pure) | `src/__tests__/lib/menu/promo-label.test.ts` |
| 6 | unit (pure) | `src/__tests__/lib/order/cart.test.ts` (void from a menu refetch) |
| 1–4 | component (mock API) | `src/__tests__/components/order-entry/SeatSheet-open.test.tsx` · `src/__tests__/components/order-entry/JoinDialog.test.tsx` |
| 5 | component | table summary test from BRIEF-062 (extend) |
| 6, 7 | component (mock socket) | `src/__tests__/app/order-menu-live.test.tsx` |
| 8 | manual + command | recording in the handoff + gates |

## 7. Run proof
```text
POS and phone open the same free seat within 1 s → one visit; the loser's phone shows the dialog (screen recording). Gates pass; mocks can return 201 / 200
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 J2 + menu·7–8; HeroUI Native dialog / spinner / toast.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none`
- **Pre-decided (pending Field approval of this Draft):** no new package · promo label = web customer rule (first window only) · menu refetch on both menu events + 60 s.

## 10. Dry Run — walk the build steps (before Ready)
To do before Ready: a **fresh agent with only this brief and the repo** walks §11 step by step (workflow §3.2). Rev 1's fact check (below) is input, not the walk.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | | | |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |

**Builder's choice**
| Item | Bound |
|---|---|
| `useMenuLive` interval handling | inside `src/hooks/`, 60 s fixed, no new setting |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:45-48` (Rev 1) | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | **BRIEF-075 merged** (send + void lines) · **BRIEF-062 merged** (table summary sheet) · BRIEF-059 (socket) — none merged · BRIEF-011 merged ✅ (open / attach API) · **Unblocks** none | **open — stays Draft until merged** |
| C | Design snapshot approved; tokens/font match *(ui)* | see §8 | re-check at Ready |
| D | Run proof feasible *(runproof · ui)* | — | needs Field: dev DB promo item whose window ends within the run-proof hour (old task B1); two devices for the open race |
| E | Every Read list section exists and names the exact rows | Rev 1 dry run rows | re-check at Ready |

**Executor scan:** required (hard flag: concurrency/tx) — `scan BRIEF-076` before Ready

**Rev 1 planner check (2026-11-05, Cowork — old format, kept as evidence):**
| Check | Verified against repo | Result |
|---|---|---|
| Existing schema / entities | `contracts/src/schemas/visits.ts:54-74` (`VisitOpener`, `Visit.openedBy` nullable, `openedVia`) · `visits.ts:85-105` (`StaffOpenViaSchema` `pos`/`app`, `OpenVisitRequest`, `OpenVisitResponse`) · `events/menu.ts:5-25` | all exist |
| Wiring & protected files | `backend/src/modules/venue/infrastructure/http/visits.controller.ts:47-63` (`POST /visits`, `visits:open`, 200 on attach / 201 on create) · `modules/order/application/sold-out.service.ts:135` + `modules/menu/application/menu-write.service.ts:211` (events go to the `staff` room) · `IamCore.ts:79-92` (พนักงาน has `visits:open`) | app-side only; no protected file |
| Packages & peer versions | none needed | **no new package** |
| Gate scripts exist | `app/mobile/package.json:45-48` | all exist |
| E2e harness & isolation | n/a — no mobile e2e harness | component + unit |
| Dependencies merged · overlap | BRIEF-011 merged ✅ · **075, 062, 059 not merged** | **stays Draft** · 062's summary-sheet file is edited here → never run in parallel with 062 / 077 |
| UI tokens & components | HeroUI Native `dialog`, `spinner`, `toast` present | none missing |
| Contract nullability vs DB | `visits.ts:69-70` `guestLabel`, `openedBy` nullable | AC-3 covers both |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Verify executor *Assumed* rows · confirm 075 + 062 merged | checked | — |
| 1 | `lib/menu/promo-label.ts` + cart "void from menu" function | unit green | 6, 7 |
| 2 | `lib/api/visits.ts` `openVisit()` + mock (201 / 200 / 403) | unit green | 1–4 |
| 3 | Seat sheet free-tile flow + `JoinDialog` | component green | 1–4 |
| 4 | "สั่งออเดอร์" on the table summary sheet | component green | 5 |
| 5 | Live menu: event refetch, 60 s interval, notice, void lines; promo label in rows | component green | 6, 7 |
| 6 | Run proof (two-device race) | all gates green | all |

## Open questions (for Field)
- **Q-lock — mobile acceptance tests.** The kit locks acceptance tests only when `e2e` is on; mobile has no e2e harness. *Cowork recommends:* turn `e2e` on and treat the AC-mapped component tests in §5 as the acceptance set written red at Step 0 and locked (`check-lock.sh` accepts `*.test.tsx`) — decide once for all mobile briefs.
- **Q-scope — two flows** (open a free seat · live menu). Kit triage allows one flow per brief. *Cowork recommends:* split live menu + promo labels into its own brief, or record `owner-accepted oversize` in **Flags**.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
