# Audit — BRIEF-090 Stock availability: a drink runs out on its own, "ยังมีของ" overrides it (stock slice ③)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 — Cowork planned the brief; implementer is Antigravity |
| **Brief revision** | 3 · **Audited S** `953bd76` · **Lock commit** `019099e` |
| **Flags** | concurrency/tx (hard) → TX-1 … TX-6 · owner-accepted oversize |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-availability.e2e-spec.ts` "AC-1 …" · run proof `GET /api/menu/items/:id` → `availableNow false`, `out_of_stock`, `blockedBy` with ขวด / `700.000` / ml |
| A2 | pass | "AC-2 …" (the one case green at red — a regression guard, disclosed in the handoff lock section) |
| A3 | pass | "AC-3 …" · `menu-catalog.service.ts` `allActiveVariantsBlocked` |
| A4 | pass | "AC-4 …" · `variantReason` / `menu-availability.ts` reason order |
| A5 | pass | "AC-5 …" · `customer-menu.service.ts` maps variants field by field |
| A6 | pass | "AC-6 …" · run proof order 2 → 409 `ITEM_UNAVAILABLE` `out_of_stock` |
| A7 | pass | "AC-7 … (I-1)" |
| A8 | pass | "AC-8 …" · exact check `verifyNotBlocked` after `lockTracked`, before writes (`stock-deduction.service.ts`) |
| A9 | pass | "AC-9 …" · `stock-events.publisher.spec.ts` |
| A10 | pass | "AC-10 …" |
| A11 | pass | "AC-11 …" (auto-86 on and off) · `lowStatusOf` uses `lowTracked` (A/B, active) |
| A12 | pass | `stock-override.e2e-spec.ts` "AC-12 …" (409 then same `Idempotency-Key` → 201) · run proof override → order 3 201 |
| A13 | pass | "AC-13 …" · `resolveClaimedQty` |
| A14 | pass | "AC-14a/b/c" (repeat no second event; concurrent overrides one row; override ∥ 86 no 500) · `stock-override.service.spec.ts` |
| A15 | pass | "AC-15 …" · override keyed `(inventory_item_id, menu_item_id)` in `FIND_BLOCKED_INGREDIENTS_SQL` |
| A16 | pass | "AC-16 …" (null while ≤ 0, set at 0 → 45, `status 'open'`, blocked again at 0) · `clearRestoredOverrides` |
| A17 | pass | "AC-17 …" (200 `[]` no event · 404 message `ไม่พบเมนู` · 403) |
| A18 | pass | "AC-18 …" · `sold-out.service.ts` `reason: outcome.available ? null : 'sold_out'` |
| A19 | pass | "AC-19 …" · `stock-item.service.ts` `trackedStateFlippedAtZero` + `notifyIfFlipped` after the `@Transactional` methods return |
| T1 | pass | every §6 row has a test asserting stock values, rows, response bodies or socket payloads; failure cases present (AC 6, 8, 13, 17) |
| T2 | pass | Lock `019099e` = first `test(BRIEF-090): acceptance (red)` in `main..S`, 2 files only; red = assertions (handoff, CI 48743914888). `git diff 019099e 953bd76` on both locked files: empty. No `.skip` / `.only` / `xit`. *Owner approvals*: none needed. |
| P1 | pass | Protected paths in `main...S`: `docs/api/openapi.json` → §9 unlock · `docs/briefs/BRIEF-090-…md` → seed packaging · `docs/features/stock/design.md` → *Slices* ③ status only (executor-editable status row listed in §11 Step 7, `agent-boundaries.md`) |
| P2 | pass | runtime ↔ `runproof` · contracts + events ↔ `guard` · no schema, no screens (frontend = P-14 copy + fixtures only) |
| P3 | pass | Only `inventory/domain/stock-item.types.ts` is outside §4, disclosed with its reason (P-16 outcome type, NEST-18). `http-exception.types.ts`, `create-openapi-document.ts` are in §4. |
| F: TX-1 | pass | concurrent orders → item `FOR UPDATE` + exact check (AC 8); concurrent / repeated overrides → item lock, open-override read after the lock, insert only missing (AC 14a/b) |
| F: TX-2 | pass | tracked state read from locked rows (`ILedgerItem.auto86Enabled`, `isAuto86Depleted`); clear only on a ≤ 0 → > 0 crossing under the lock; override takes `menu_item` share lock (`getOrderable … { lock: 'share' }`) before stock locks inside one `@Transactional` (`stock-override.service.ts` `applyOverride`) — closes the FK `KEY SHARE` deadlock with the 86 (AC 14c) |
| F: TX-3 | pass | `StockBlockedError` caught only by `instanceof`, after the transactional method has rolled back (`order.service.ts` `runInsert`); no DB error caught inside `createOverride` |
| F: TX-4 | pass | all emits after commit: `OrderService.publish` (inside its existing try), `OrderAdjustmentService.publishEvents`, `SoldOutService.publish`, `StockOverrideService.announceIfInserted`, `StockItemService.notifyIfFlipped`; `StockEventsPublisher` uses plain reads and catches + warns every error |
| F: TX-5 | pass | AC 12 (409 not cached, same key re-runs → 201) · AC 14a (repeat writes nothing, no second event) |
| F: TX-6 | pass | handoff *Callers affected*: menu catalog readers, deduction callers, stock-item edits, event payload consumers — each with its e2e / unit result; full e2e 52 files / 373 green; frontend 79 / 371 green |
| U1 · U2 | n/a | `UI: none` |
| R1 | pass with risk | No `any`, `@ts-ignore`, skips, silent catches or compressed code added. NEST-01/02/05 (Inventory imports neither Menu nor Order; sink pattern), NEST-11 (after `7c10848`), NEST-55 respected. `as unknown as` in 4 new unit specs and NEST-71 growth → *Outside the checklist* #1, #2 (same open decisions as BRIEF-089 audit #1, #2). |
| D1 | pass | `design.md` *Slices* ③ → `built — BRIEF-090`; I-1 holds (no path cancels waiting lines; AC 7) |
| D2 | pass | gates with commands + exits, isolated e2e DB disclosed, lock red output, pre-handoff review, brief check (0 gaps), Builder's choices inside their bound, run proof verbatim incl. `stock.override` log, disclosures. *Work commit* + CI run appended uncommitted. |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-05 / design *Rules* (module boundary) | Suggest | `app/backend/src/modules/order/application/stock-events.publisher.ts` `toThousandths` | Current: a private copy of the inventory decimal parser (no 3-digit cap check, different from `inventory/domain/stock-quantity.ts`). → Updated: have `StockCrossing` carry `wasOut` / `isOut` / `crossedLow` computed by inventory (which owns the maths), so the publisher compares booleans and needs no parser. Behaviour today is correct for DB-scale strings. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | CORE-01 lists `as unknown as` for review with no test-double exception; 4 new unit specs use it for service doubles, following the pattern in ~26 specs on `main`. Same open question as BRIEF-089 audit #1. | `stock-availability.service.spec.ts`, `stock-events.publisher.spec.ts`, `stock-override.service.spec.ts`, `menu-catalog.service.spec.ts` | one decision for both: narrow test-double exception in `core.md` · or accept |
| 2 | `risk` | NEST-71 (≤ 5 constructor injections) — `OrderService` 11, `OrderAdjustmentService` 9, `SoldOutService` 10 after P-9's publisher (already over on `main`; disclosed). Third brief in a row to grow them. | constructors of the three services | **order-module split brief in `BACKLOG.md`** (recommended, with BRIEF-087 §10 known risk) · or accept |
| 3 | `risk` | e2e ran on its own DB + Redis port because BRIEF-089/091 ran at the same time — the shared `bar_test` problem from BRIEF-089 audit #3 recurs. | handoff *Gates* | per-worktree test DB / Redis prefix chore · or accept |
| 4 | `taste` | DR-048 Locks (P2–P4 lines) are still not folded into `stock/design.md`; this brief built A3 from the DR directly. | `docs/features/stock/design.md` P2 / P3 | Cowork, on a docs branch |

CI on S (run 48749304331): `lock` success, `checks` running at audit time — `pr-review` checks `ci` green on H.

## Next
▶️ **Next → kj (Antigravity)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR.
```
ship BRIEF-090
```
