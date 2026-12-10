# Audit — BRIEF-085 Stock items: create the stock tables and the items API (stock slice ①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header *Auditor Cowork*) · **Date** 2026-12-11. The builder was Claude Code (handoff *Implementer*). Cowork planned the brief but wrote and fixed no code. |
| **Brief revision** | 3 · **Audited S** `86fc23c` · **Lock commit** `d5d2ebb` |
| **Flags** | migration on existing rows (MIG) · idempotency + transaction (TX) · auth: permission seed (SEC). All three hard; owner-accepted oversize. |
| **Recommendation** | **PASS** |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `stock-schema.e2e-spec.ts:71` "creates the 9 stock tables, both enums, the 8 indexes and the 3 updated_at triggers" · `:75` down/up + existing venue → `'10.00'` (`:94-98`) · run proof revert → 0 tables, run → back |
| A2 | pass | `stock-schema.e2e-spec.ts:103` grants by fixed policy ids · `:120` Owner `GET /api/me/permissions` · `iam-seed.e2e-spec.ts` Staff list |
| A3 | pass | `inventory-items.e2e-spec.ts:84` (body + one `opening` row with `created_by` = caller, `:103`) · run proof `psql` row `has_actor t` |
| A4 | pass | `inventory-items.e2e-spec.ts:108` (`'0.000'`, `averageCost null`, `'out'`, no transaction) |
| A5 | pass | `inventory-items.e2e-spec.ts:116` (a) replay equal body (b) `Promise.all` same key → one item, one row (c) 409 `IDEMPOTENCY_KEY_REUSED`, nothing written |
| A6 | pass | `inventory-items.e2e-spec.ts:139` |
| A7 | pass | `inventory-items.e2e-spec.ts:157`: 13 requests over the 8 P-5 rules; item count 0 after |
| A8 | pass | `inventory-items.e2e-spec.ts:184`: stock and cost unchanged; `updatedAt` equals the stored trigger value (`:207`) |
| A9 | pass | `inventory-items.e2e-spec.ts:210` |
| A10 | pass | `inventory-items.e2e-spec.ts:226` |
| A11 | pass | `inventory-items.e2e-spec.ts:234` (hidden from list; repeat returns an equal body) |
| A12 | pass | `inventory-items.e2e-spec.ts:246-280`: category, low-or-out, `q` case-insensitive + trim + `%` escape, `lower(name)` order, C `status null`, invalid → 400. The brief's §6 fixture line "q=JAM matches Jim Beam" was wrong; the test follows P-7 and the handoff discloses it. |
| A13 | pass | `inventory-items.e2e-spec.ts:288`: Staff 403 ×4; unknown and non-uuid ids 404 |
| T1 | pass | every §6 row has a test asserting the outcome: body fields, DB rows, error `code`. Failure cases present (A5c, A6, A7, A9, A10, A13). |
| T2 | pass | lock SHA `d5d2ebb` = first `test(BRIEF-085): acceptance (red)` in `git log main..86fc23c` · red output in handoff is assertions (one afterAll cleanup error after every case already failed, disclosed) · `git diff d5d2ebb 86fc23c -- <4 lock files>` is **empty** · no `.skip`, `.only` or `xit` in `app/backend/test`, `contracts/src` |
| P1 | pass | protected files in the diff: `docs/api/openapi.json` (§9) · `iam-seed`, `updated-at-trigger` (§9 P-12, `d5d2ebb` trailer + *Owner approvals* row) · `iam-guard`, `iam-staff` (counts only, `8397da2` trailer `Approved-by: Field (e2e-change)` + *Owner approvals* row "Field OK'd the exact diff in session") · stock `design.md`, `ui.md`, `requirements.md`, `field-kit-lessons.md` (§9 seed) · brief and handoff (own docs). The `8397da2` diff only moves `toHaveLength` numbers (+2 per role holding the codes); no assertion removed. |
| P2 | pass | runtime code ↔ `runproof` (done) · migration and contracts ↔ `guard` · no screen files, `ui` off |
| P3 | pass | outside the §4 code map: `scripts/create-openapi-document.ts` (needed to publish the routes; disclosed), `iam-guard` / `iam-staff` (disclosed), `domain/stock-status.ts`, `domain/stock-item.errors.ts`, `persistence/stock-item.sql.ts` + specs (*Builder's choice*, inside `modules/inventory/`) |
| F: TX-1 | pass | same key twice → Redis gate (`stock-items.controller.ts` `create` → `idempotency.begin`); same name, different keys → unique index `uq_inventory_item_name_active` caught as 23505 (`stock-item.sql.ts` `isNameCollision`) |
| F: TX-2 | pass | PATCH and archive load the row `FOR UPDATE` (`stock-item.typeorm-repository.ts` `lockById`, `pessimistic_write`) inside `@Transactional()` before the archived and unit checks |
| F: TX-3 | pass | 23505 → `StockItemNameTakenError` rethrown out of the transaction; the 409 translation happens in the public `create` / `update` after rollback (`stock-item.service.ts` `translateNameClash`) |
| F: TX-4 | pass | Redis idempotency `begin` / `finish` / `cancel` sit in the controller, outside `createWithOpening`'s transaction |
| F: TX-5 | pass | A5 (a)/(b): replay equal body, one item, one opening row |
| F: TX-6 | pass | `clearStaffAndVenue` changed → full e2e suite green (327, handoff *Callers affected*); `PERMISSION_CODES` widened → frontend and mobile typecheck and test green; no existing transaction boundary moved |
| F: SEC-1 | pass | all 4 routes `@RequirePermissions('inventory:manage')` (`stock-items.controller.ts`); A13 Staff 403; route coverage e2e green |
| F: SEC-2 | n/a | single venue; there is no ownership scope for stock items |
| F: SEC-3 | n/a | no token or session change |
| F: SEC-4 | pass | opening cost is stored as the client typed it (owner-entered cost, not a charged price); no money is computed |
| F: SEC-5 | pass | no logging added; error bodies carry codes and Thai messages only |
| F: SEC-6 | n/a | no CORS or socket change |
| F: MIG-1 | pass | additive; `down` drops triggers → tables → enums → column → seed rows, the exact reverse of `up` (`1763700000000-StockCore.ts`); down/up proved in `stock-schema.e2e-spec.ts:75` and `updated-at-trigger` AC-5; no merged migration edited |
| F: MIG-2 | pass | `venue.loss_threshold_pct NOT NULL DEFAULT 10`; existing row → `'10.00'` (`stock-schema.e2e-spec.ts:94-98`) |
| F: MIG-3 | pass | old code never reads the new tables, and `Venue` entity does not map the new column. The policy_permission inserts are `ON CONFLICT DO NOTHING`, so they are safe if `IamAdminService.onApplicationBootstrap` adds the codes to ทั้งหมด first. Cached permissions refresh within 15 min (`effective-access.ts:3`) or on that bootstrap's version bump. |
| F: MIG-4 | n/a | no type or precision change to an existing column |
| R1 | pass | CORE-01 no type cheats · CORE-03 outcome assertions · CORE-07 none skipped · NEST-02 port `IStockItemRepository` in `domain/ports/` · NEST-44 `LIMIT 500` (P-7 recorded) · NEST-50 `save()` only, archive = soft delete · NEST-56 `InventoryItemEntity extends BaseEntity`; ledger and recipe entities plain (P-11) · NEST-94 exception per P-14. One Suggest: finding 1. |
| D1 | pass | `design.md` *Slices* row ① status set (`0b7b80a`). The *As-is* bullet and row wording belong to Cowork (brief §4); see *Outside* 2. No `INVARIANTS.md` row touched (I-1 / I-2 start in ②–③). |
| D2 | pass | handoff has gates with exits, the seed baseline, lock red output, *Owner approvals*, run proof (with the first-attempt script bug disclosed), Builder's choices inside their bounds, files outside the code map, callers affected, questions the brief did not answer |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 | Suggest | `app/backend/src/modules/inventory/application/stock-item.service.ts` `actorId()` | **Current:** when cls has no `userId`, returns `null`, so the opening row would be written with `created_by NULL` without any error. **Updated:** throw (the route is behind `PermissionsGuard`, so a missing actor is a bug, not a state), or rely on one shared helper. Behaviour today matches `AuditSubscriber`, and A3 proves the caller is stamped, so it does not block. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The unit lock (P-10) is checked under the item's row lock, but stock ② will insert recipe lines without taking that lock. A PATCH that changes the unit and a recipe save that runs at the same moment could both succeed. | `stock-item.service.ts` `verifyUnitChange` | fix in ② (the recipe save should lock the referenced items `FOR SHARE` / `FOR UPDATE`) · accept · add to checklist |
| 2 | `taste` | `design.md` *Slices* row ① still reads "archive / delete" (DELETE was dropped, P-16), and *As-is* bullet 1 still says the tables were never migrated. Cowork updates both on the next docs branch. | `docs/features/stock/design.md` *Slices*, *As-is* | — |
| 3 | `taste` | `migration down` removes every grant of the two inventory codes, including any an admin added to a custom policy. This is acceptable for a revert. | `1763700000000-StockCore.ts` `down` | — |
| 4 | `taste` | The kit lessons log should gain the handoff's point: briefs that add permission codes must unlock every spec that counts codes (`iam-guard`, `iam-staff`), not only `iam-seed`. | `docs/field-kit-lessons.md` | — |

## Next
▶️ **Next → Claude Code** · model standard · effort low. The audit passed; next is the ship commit (this report unchanged + the final handoff), then the PR.
```
ship BRIEF-085
```
