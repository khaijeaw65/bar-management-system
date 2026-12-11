# Audit — BRIEF-087 Stock recipe + deduction: orders take stock, cancels give it back (stock slice ②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 — Cowork planned the brief (Draft → Ready) but did not build, fix or pair on it; implementer is Claude Code |
| **Brief revision** | 3 · **Audited S** `ea9cc2a` · **Lock commit** `c176271` |
| **Flags** | concurrency/tx (hard) → TX-1 … TX-6 |
| **Recommendation** | PASS |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `inventory-recipes.e2e-spec.ts` "AC 1: replaces the recipe, repeats safely, and an empty list clears it" · run proof PUT body `lines[0].quantity "45.000"` |
| A2 | pass | `inventory-recipes.e2e-spec.ts` "AC 2 …" · `recipe.service.spec.ts`. Code: missing item → 404 (`recipe.service.ts` `verifyItems`), added archived → 409 (`verifyNoArchivedAdded`), variant FK by constraint name → 404 outside the transaction (`recipe.sql.ts` `isUnknownVariant`, `recipe.service.ts` `replace`) |
| A3 | pass | `inventory-recipes.e2e-spec.ts` "AC 3 …" (after `fe24e60`, Owner in fixture) · `@RequirePermissions('menu:write')` (`recipes.controller.ts`) |
| A4 | pass | `stock-deduction.e2e-spec.ts` "AC 4 …" (Jameson `2010.000`, one row with snapshot/reference/actor, none for Lime/Syrup) · run proof `2010.000` + ledger `usage|-90.000|1.1143|order_item` |
| A5 | pass | "AC 5 …" · `order.service.ts` `insertForGuest` passes `null` · `order.service.spec.ts` P-12 (b) |
| A6 | pass | "AC 6 …" |
| A7 | pass | "AC 7: stock may go negative" |
| A8 | pass | "AC 8: a failing deduction rolls the whole order back" · deduction runs inside `insert` / `insertForGuest` `@Transactional()` (`order.service.ts`) · P-12 (c) |
| A9 | pass | "AC 9 …": `Promise.all` void + new order → `2055.000`, rows {usage −90, cancel +90, usage −45} |
| A10 | pass | "AC 10 …" (cancel row copies snapshot + reference, `reason`/`notes` null) · run proof `2100.000` + `cancel|90.000|1.1143|order_item` |
| A11 | pass | `it.each(['accepted','sent','issue'])` "AC 11 …" (issue via `flag-issue` from pending) · `order-adjustment.service.spec.ts` (accepted · ready · sent · issue) |
| A12 | pass | "AC 12 …" (comp 0 rows; void after comp 409) |
| A13 | pass | "AC 13 …" two tables, both `created_by` null, `updated_by` ≠ Manager · CLS clear wraps the visit loop + single return (`sold-out.service.ts` `voidLines` → `voidVisitsAndReturnStock`) |
| A14 | pass | "AC 14 …" give-back `+90.000` after recipe → 60 · amounts from `usageRowsFor` (`stock-ledger.typeorm-repository.ts`) |
| A15 | pass | "AC 15 …" |
| A16 | pass | "AC 16 …" one 200 / one 409, one `cancel` row · line lock `FOR UPDATE OF i, t, v` (`order.sql.ts`) |
| A17 | pass | "AC 17 …" same order id, one `usage` row · replay served by the existing idempotency gate (`orders.controller.ts`) |
| T1 | pass | every §6 row has a test asserting stock values and ledger rows (not only status codes); failure cases present (AC 2, 3, 8, 12, 16). Ledger pairs asserted as sets (`pairs` / `sortedPairs`), as §6 requires. |
| T2 | pass | Lock `c176271` = first `test(BRIEF-087): acceptance (red)` in `main..S`; red output = assertions (handoff *Acceptance lock*, CI 48722701850: 404 ≠ 200/400/403). Net `git diff c176271 ea9cc2a` on the 2 locked files: +1 `insertStaff(dataSource, 'Owner')` (enables guard enforcement — makes AC 3 stricter) and +1 `id: expect.any(String)` in AC 4's expected row (the query selects `id`; no asserted value removed). Both in `fe24e60` with `Approved-by: Field (e2e-change)` and an *Owner approvals* row. No `.skip` / `.only` / `xit` in the diff. |
| P1 | pass | Protected paths in `main...S`: `docs/api/openapi.json` → §9 unlock (regenerated) · `docs/briefs/BRIEF-087-…md` → seed packaging, unchanged since `2208255` · `docs/features/stock/design.md` → one cell (*Slices* ② status). That edit needs no §9 unlock: `agent-boundaries.md` *Workflow & Spec Documents* lets executors update `design.md` status rows listed in the brief's build steps within the brief PR, and §11 Step 7 lists it — this answers the handoff's open question. |
| P2 | pass | runtime code ↔ `runproof` on · contract change (`stock.ts`) ↔ `guard` on · no schema, no screens |
| P3 | pass | Outside §4, each disclosed with a reason: `inventory/domain/recipe.errors.ts`, `inventory/infrastructure/persistence/stock-ledger.query.ts` + spec, `order/infrastructure/persistence/order-insert.rows.ts` (moved unchanged for NEST-70), `docs/handoffs/BRIEF-087.md`. |
| F: TX-1 | pass | same request twice: order replay → existing `Idempotency-Key` gate (AC 17); double void → line row lock + `cancelledAt` check → 409 (AC 16) |
| F: TX-2 | pass | stock read-then-write under `pessimistic_write` in id order, then one `save` (`lockItemsQuery`, `saveOnHand`); ticket status read under `FOR UPDATE OF i, t, v`; recipe item checks on `FOR SHARE` rows after a per-variant advisory lock; sold-out uses only ids `cancelLines` actually cancelled, plus `answeredLineIds` guard against a second give-back |
| F: TX-3 | pass | variant FK `23503` matched by constraint name, translated in `RecipeService.replace` after the `@Transactional()` method has rolled back; any other error rethrown |
| F: TX-4 | pass | no external call or emit added inside a transaction; `logDeducted` runs after `insert` / `insertForGuest` return (`order.service.ts` `place`, `placeAsGuest`) |
| F: TX-5 | pass | AC 17 (replay takes stock once) · AC 16 (retried void refused, gives back once) |
| F: TX-6 | pass | handoff *Callers affected*: `OrderRepository.insert`, `lockItemForAdjustment`, `cancelLines` callers and their e2e (`order`, `customer-order`, `order-snapshots`, `customer-payment*`, `void-comp`, `menu-sold-out`, `ticket`, `ticket-issue`) re-run green, no test changed; unit specs updated (fixture `ticketStatus`, constructors) |
| U1 · U2 | n/a | `UI: none` |
| R1 | pass with risk | CORE-01/02/03/06/07: no type cheats, silent catches, invented fallbacks, skips or compressed code in the diff (grep of added lines). NEST-02 ports, NEST-05 (`InventoryModule` exports only `StockDeductionService`, no `MenuModule` import), NEST-11 (public methods are named-call pipelines after `fa1fee9`), NEST-50/51 (one `find` + one `save`; recipe hard delete = P-11 exception), NEST-55 respected. **NEST-71** (≤ 5 constructor injections): already exceeded on `main` in all three order services; P-6/P-7 add the stock port (+ `ClsService`) — see *Outside the checklist* #1. |
| D1 | pass | `design.md` *Slices* ② → `status: built — BRIEF-087`; I-2 enforced by the deduction inside the order transaction (AC 8); I-1 untouched (no availability change in this slice) |
| D2 | pass | gates with commands + exits (re-run after `fa1fee9`), lock, owner approvals, run proof verbatim incl. after-commit log line, Builder's choices, questions, disclosures (NEST-71, P-11, known risk), callers affected. *Work commit* + CI run appended uncommitted. |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | D2 | brief §10 *Builder's choice* bound ("inside `app/backend/src/modules/inventory/` and the files in §4") | Suggest | `app/backend/src/modules/order/infrastructure/persistence/order-insert.rows.ts` | Current: a file split outside the stated bound, reported under *Files outside the code map*. → Updated: also list it as a Builder's choice with its reason (NEST-70 after P-6 grew the repository). Disclosure is already there; no code change. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | NEST-71 (≤ 5 constructor injections, `[review]` Must) is broken on `main` by `OrderService` (8), `OrderAdjustmentService` (7), `SoldOutService` (8). The Field-approved P-6 / P-7 add the stock port (and `ClsService` to `OrderService`), so they grow to 10 / 8 / 9. The fix is a split of those services, outside this brief; the executor disclosed it. | `order.service.ts` constructor · `order-adjustment.service.ts` constructor · `sold-out.service.ts` constructor | fix now · **accept + add to the order-module cleanup brief in `BACKLOG.md`** (recommended, together with §10 *Known risk*) · add to `audit.md` |
| 2 | `taste` | Pre-push hook (`ops/gates/pre-push.sh`, all packages in parallel) failed once on load and passed on retry — same cause as BRIEF-086's `--concurrency=1`. | handoff *Gates* | — (kit topic: `/lesson`) |
| 3 | `taste` | `PermissionsGuard` does not enforce until an Owner exists; any future §6 with a 403 AC should insert an Owner (handoff *Questions*). | `common/guards/permissions.guard.ts:47` | — (planner note for next briefs) |

CI on S (run 48727040563): `lock` success, `checks` still running at audit time — `pr-review` checks `ci` green on H.

## Next
▶️ **Next → kj (Claude Code)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR.
```
ship BRIEF-087
```
