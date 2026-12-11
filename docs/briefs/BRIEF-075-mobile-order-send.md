# BRIEF-075 — Staff app: take order ② — send the order, retry safely, sold-out / closed / no-permission (M6b)

| | |
|---|---|
| **Owner** | Field · **Implementer** methee (Metee, executor agent — DR-030) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: staff-order-entry` → [requirements](../features/staff-order-entry/requirements.md) · design `docs/design/CD-14-handoff.md` rev 5 (cart·1–11, leave, §4 "Send order" row) · see BRIEF-074 Q1 · Backlog: none — DR-009 "take order S1" · demo "phone order → POS live" (kj state, Carry over) |
| **Status** | Draft · **Revision** 3 |
| **Depends on** | **BRIEF-074 merged** (cart reducer, item sheet, menu route) — not merged · BRIEF-012 merged ✅ (place-order API) · **Unblocks** BRIEF-076 |
| **Sections on** | `ui` `runproof` |
| **Flags** | concurrency/tx (idempotent send — retry must never duplicate) · new pattern (safe send) — hard flags 1 |

## 1. Goal
The waiter taps "ส่งออเดอร์" and the order reaches the bar queue and the POS within ~2 s. A flaky network never makes a double order, and every failure (sold out, table closed, permission removed) tells the waiter what to do next while keeping the cart (CD-14 J1 E7, cart·3–11).

## 2. Scope
### In
- **Send** — primary lg "ส่งออเดอร์" in the cart sheet → `POST /visits/:visitId/orders` (body `PlaceOrderRequestSchema` from the cart, header `Idempotency-Key`). Button pending (cart·3) and ignores extra taps while a request is in flight.
- **Idempotency key** (CD-14 §4): a UUID from `expo-crypto` `randomUUID()` (installed by BRIEF-022). Kept in the cart reducer; **any cart edit makes a new key**; "ลองส่งอีกครั้ง" without an edit reuses the same key, so a timeout after a successful save replays the same order (server `idempotency.service.ts`).
- **Success 201** → back to ออเดอร์ with filter **ใหม่** selected (CD-14 R-b), Toast "ส่งออเดอร์ {seat} แล้ว · n รายการ" / "#{orderNo} · ฿{total}". The new card highlight comes from BRIEF-059's `order.created` path — **no second mechanism** — but 059's "ออเดอร์ใหม่" Toast is skipped for an order this phone just sent (compare the returned order id).
- **Failures** (copy exactly CD-14 §6):
  | Response | UI | Cart / key |
  |---|---|---|
  | no response / timeout / 5xx | Alert cart·6 "ส่งออเดอร์ไม่สำเร็จ ลองอีกครั้ง" + "ลองส่งอีกครั้ง" | kept · **same key** |
  | `409 ITEM_UNAVAILABLE`, `data.details[] {variantId, reason}` | matching lines turn void: "หมดแล้ว — ลบออกเพื่อส่งต่อ" (`sold_out`) / "หมดเวลาโปร — ลบออกเพื่อส่งต่อ" (`out_of_window`) + summary Alert (cart·5 / ·9); send disabled until every void line is removed | kept · new key after the removal (it is an edit) |
  | `409 INVALID_STATE_TRANSITION` (visit closed) · `404 NOT_FOUND` (visit gone) | Alert cart·7 "โต๊ะนี้ถูกปิดแล้ว" + "กลับไปคิวออเดอร์"; send disabled | dropped on leave |
  | `403` | Alert cart·11; send disabled; refetch `/me/permissions` | kept |
  | `409 IDEMPOTENCY_KEY_REUSED` / `409 CONFLICT` | treated like the network row (rare: key rotation should prevent REUSED) | kept · REUSED → new key |
- **`ApiError.data`** — extend the BRIEF-022 client so `ApiError` carries the envelope's `data` (needed for `details`). Screens still branch on `error.code` only.
- **Charge items** (`itemType='charge'`, e.g. ค่าเปิดขวด): now tappable; the item sheet titles the name chips "คิดกับใคร?" and "เพิ่มลงตะกร้า" stays disabled until a name is chosen, FieldError "ค่าบริการต้องระบุชื่อลูกค้า" (CD-14 cart·2 rule, asked inside the item sheet because every item already opens it). Cart line shows chip "ค่าบริการ".
- **Leave** — header back or Android back with a non-empty cart → Dialog "ยกเลิกตะกร้า?" / "รายการในตะกร้าจะไม่ถูกส่ง" · "อยู่ต่อ" · danger "ทิ้งตะกร้า". Empty cart → no dialog. Not shown after a successful send.

### Out (do NOT build here)
- Open a free seat, join dialog, "สั่งออเดอร์" from the table sheet, live menu updates while the menu is open → BRIEF-076.
- Undo after add (no quick add on the phone), rate-limit notice (web `RATE_LIMITED` — staff app has no rate limit today), persisting the cart.
- Any change to `app/backend`, `app/frontend`, `app/packages/contracts`.

### Contract (consume, don't change)
| Call | Permission | Body / returns |
|---|---|---|
| `POST /visits/:visitId/orders` + header `Idempotency-Key: <uuid>` | `orders:create` | `PlaceOrderRequest` → `201 Order` · replay → same `Order` · errors above |
- Error envelope `{ status, code, message, data }`; `ITEM_UNAVAILABLE` puts `{ details: UnavailableLine[] }` in `data` (`UnavailableLineSchema`).
- **Contracts changes:** none.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Cart T3 (2× ช้างดราฟต์ + 1× โอลด์แฟชั่น) → ส่งออเดอร์ | exactly one `POST /visits/{id}/orders`, body passes `PlaceOrderRequestSchema`, header is a UUID; 201 → queue on filter ใหม่ + Toast "ส่งออเดอร์ T3 แล้ว · 3 รายการ"; no extra "ออเดอร์ใหม่" Toast for this order |
| 2 | Send tapped 3 times fast | one request |
| 3 | First send times out, then "ลองส่งอีกครั้ง" | second request has the **same** key; cart intact between; after a qty change the next send has a **new** key |
| 4 | `409 ITEM_UNAVAILABLE` for one variant (`sold_out`) | that line is void with its copy, send disabled; removing it re-enables send |
| 5 | `409 INVALID_STATE_TRANSITION` · `403` | cart·7 with "กลับไปคิวออเดอร์" · cart·11 with cart kept and `/me/permissions` refetched; send disabled in both |
| 6 | Charge item opened | add disabled until a name is picked; cart line shows "ค่าบริการ" and sends `orderedByName` |
| 7 | Back with items (header and Android back) | dialog; "อยู่ต่อ" keeps the cart; "ทิ้งตะกร้า" → queue; empty cart → no dialog |
| 8 | Real device + gates | Android dev build over the tunnel: phone sends a T3 order → POS orders board shows it within ~2 s; airplane mode during send, then retry → POS shows **one** order. Gates pass; mocks mode sends to a mock that can return each error |

## 4. Code map
| File | Owns |
|---|---|
| `src/lib/api/client.ts` | edit |
| `src/lib/api/orders.ts` | new, or edit if BRIEF-060 landed first |
| `src/lib/order/cart.ts` | edit |
| `src/lib/order/item-draft.ts` | edit |
| `src/hooks/usePlaceOrder.ts` | — |
| `src/components/order-entry/{CartSheet,ItemSheet}.tsx` | edit |
| `src/components/order-entry/LeaveDialog.tsx` | — |
| `src/app/order/[visitId].tsx` | edit |
| `src/app/(tabs)/orders.tsx` | edit |

## Read list
Executor and auditor read **only these sections** of the linked files (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/features/staff-order-entry/requirements.md` | Flow 4–5 · R3, R4 | what this slice delivers |
| `docs/design/CD-14-handoff.md` rev 5 | §4 "Send order" row · §6 copy · cart·1–11 · leave · J1 E7 · R-b | send, failures, leave dialog |
| `app/packages/contracts/src/schemas/orders.ts` | 144-160 · 191-194 | `PlaceOrderRequestSchema`, `UnavailableLineSchema` |
| `app/backend/src/common/idempotency/idempotency-key.ts` | 4-9 | key must be a UUID |
| `app/frontend/src/lib/order/cart.ts` | 122-135 | web `sendFailure` rules (read, don't copy) |

## 5. Gates
```bash
pnpm --filter @bar/mobile lint · pnpm --filter @bar/mobile typecheck · pnpm --filter @bar/mobile test · pnpm --filter @bar/mobile export:check
```
Unit / component tests the executor writes (no mobile e2e harness — `e2e` stays off, see Q-lock):
| ACs | Kind | File (expected) |
|---|---|---|
| 3, 4 | unit (pure) | `src/__tests__/lib/order/cart.test.ts` (key rotation, void marks, `sendFailure(error)` mapping) |
| 1–5 | hook / component (mock the API module) | `src/__tests__/hooks/usePlaceOrder.test.tsx` · `src/__tests__/app/order-send.test.tsx` |
| 6, 7 | component | `src/__tests__/components/order-entry/ItemSheet.test.tsx` · `src/__tests__/app/order-leave.test.tsx` |
| 8 | manual + command | screen recording in the handoff + gates |

## 7. Run proof
```text
Android dev build over the tunnel: phone sends a T3 order → POS orders board shows it within ~2 s; airplane mode during send, then retry → POS shows **one** order. Gates pass; mocks mode sends to a mock that can return each error
```
Screenshots dark + light (`mobile.md`), one result screenshot per screen AC, listed in the handoff's *AC check*.

## 8. UI
CD-14 rev 5 cart·3–11 + leave dialog; void tone token from BRIEF-074 step 1.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `none`
- **Pre-decided (pending Field approval of this Draft):** no new package · new key on every cart edit · charge name asked inside the item sheet (no separate "คิดกับใคร?" sheet) · 059 new-order Toast skipped for own order · back to queue on filter ใหม่.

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
| 7 | | | |

**Builder's choice**
| Item | Bound |
|---|---|
| Mock error switch shape | inside `src/mocks/`, dev only |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/mobile/package.json:45-48` (Rev 1) | exist |
| B | Depends-on merged · no code-map overlap with briefs in flight | **BRIEF-074 merged** (cart reducer, item sheet, menu route) — not merged · BRIEF-012 merged ✅ (place-order API) · **Unblocks** BRIEF-076 | **open — stays Draft until merged** |
| C | Design snapshot approved; tokens/font match *(ui)* | see §8 | re-check at Ready |
| D | Run proof feasible *(runproof · ui)* | — | feasible — Android dev build over the tunnel; sold-out item on the POS during the run (old task B1, executor) |
| E | Every Read list section exists and names the exact rows | Rev 1 dry run rows | re-check at Ready |

**Executor scan:** required (hard flag: concurrency/tx) — `scan BRIEF-075` before Ready

**Rev 1 planner check (2026-11-05, Cowork — old format, kept as evidence):**
| Check | Verified against repo | Result |
|---|---|---|
| Existing schema / entities | `contracts/src/schemas/orders.ts:144-160` (`PlaceOrderItemSchema` incl. `orderedByName`, `notes` nullish; `PlaceOrderRequestSchema` 1–50 lines) · `orders.ts:191-194` (`UnavailableLineSchema`) | fields match the BRIEF-074 cart line |
| Wiring & protected files | `backend/src/modules/order/infrastructure/http/orders.controller.ts:30-42,64` (route, `orders:create`, `idempotency-key` header) · `common/idempotency/idempotency-key.ts:4-9` (key must be a UUID) · `idempotency.service.ts:90-98` (`IDEMPOTENCY_KEY_REUSED`, `CONFLICT`) · `modules/order/application/order-lines.ts:135-141` (`ITEM_UNAVAILABLE` + `details`) · `common/filters/http-exception/http-exception.filter.ts:58` (`data: errorData`) · `modules/venue/application/visit.service.ts:61-66` (closed visit → `409 INVALID_STATE_TRANSITION`, missing → `404 NOT_FOUND`) | all app-side; no protected file |
| Packages & peer versions | `expo-crypto ~57.0.4` is a BRIEF-022 Pre-decided item (022 §7) — present once 022 is merged | **no new package** |
| Gate scripts exist | `app/mobile/package.json:45-48` | all exist |
| E2e harness & isolation | n/a — no mobile e2e harness | component + unit |
| Dependencies merged · overlap | BRIEF-012 merged ✅ · **BRIEF-074 not merged** (Draft) · 022 (`client.ts`) not merged | **stays Draft** |
| UI tokens & components | HeroUI Native `dialog`, `alert`, `toast` present (`node_modules/heroui-native/lib/typescript/src/components`) · void tone token from 074 step 1 | none missing |
| Contract nullability vs DB | `orders.ts:152-153` `orderedByName` / `notes` `.nullish()` | send `null` for empty, never `''` |
- Web reference for the same rules (read, don't copy): `app/frontend/src/lib/order/cart.ts:122-135` (`sendFailure`) · `app/frontend/src/app/pos/tables/[visitId]/order/_hooks/usePlaceOrder.ts`.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when | AC |
|---|---|---|---|
| 0 | Verify executor *Assumed* rows · confirm 074 + 022 merged; `expo-crypto` installed | checked | — |
| 1 | `client.ts`: `ApiError.data` + unit test | unit green | 4 |
| 2 | `cart.ts`: key, rotation on edit, `sendFailure` mapping, void marks | unit green | 3, 4 |
| 3 | `lib/api/orders.ts` `placeOrder(visitId, body, key)` + mock with switchable errors | unit green | 8 |
| 4 | `hooks/usePlaceOrder.ts` (one in-flight send) | hook test green | 1, 2, 5 |
| 5 | Cart sheet: send button, Alerts, void lines; item sheet: charge name | component green | 1, 4–6 |
| 6 | Leave dialog + back guard; success → queue filter ใหม่ + own-order Toast skip | component green | 1, 7 |
| 7 | Run proof (device, airplane-mode retry) | all gates green | all |

## Open questions (for Field)
- **Q1 — Charge name inside the item sheet** instead of CD-14's separate "คิดกับใคร?" sheet. *Cowork recommends:* yes — the phone has no quick add, so the item sheet is already open; same rule, one sheet less.
- **Q-lock — mobile acceptance tests.** The kit locks acceptance tests only when `e2e` is on; mobile has no e2e harness. *Cowork recommends:* turn `e2e` on and treat the AC-mapped component tests in §5 as the acceptance set written red at Step 0 and locked (`check-lock.sh` accepts `*.test.tsx`) — decide once for all mobile briefs.

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-11-05 | Initial Draft (Cowork) |
| 2 | 2026-11-15 | Reshaped to the field-kit 0.1.0 brief template (workflow Rev 24): Sections on / Flags replace Size / Audit depth; Read list, Code map, Run proof, Dry Run step-walk added (to do before Ready); Tasks folded into check D; local Sonar dropped (opt-in per brief). No scope or AC change. |
| 3 | 2026-11-15 | Linked to `features/staff-order-entry/` (Link row, Read list); feature-folder question resolved. |
