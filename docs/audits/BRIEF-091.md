# Audit — BRIEF-091 Purchasing: suppliers and purchase orders, with the Thai message to copy (purchasing slice ①)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`; Implementer = kj (Antigravity)) · **Date** 2026-12-11 |
| **Brief revision** | 4 · **Audited S** `719a806` · **Lock commit** `75cab08` |
| **Flags** | migration on existing rows (MIG-1…4) · brief also claims TX-1…TX-5, SEC-1, SEC-2, SEC-5 without the flag (P-7, P-8, P-15) — checked |
| **Recommendation** | PASS (after fix round 2, `a3be267`) |

## Rows
Read from the main checkout by ref (`origin/main...719a806`), branch not checked out or merged.

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `purchasing-schema.e2e-spec.ts:71` (5 tables incl. `line_no`, 6 indexes, 3 triggers, sequence, 3 constraints) · `:75` (down keeps `inventory_item`, up → `default_supplier_id NULL`) · run proof revert + run |
| A2 | pass | `purchasing-schema.e2e-spec.ts:113` · migration `1763900000000-PurchasingCore.ts:10-22` |
| A3 | pass | `purchasing-suppliers.e2e-spec.ts:64` · run proof supplier create |
| A4 | pass | `purchasing-suppliers.e2e-spec.ts:82` · `supplier.sql.ts:7-10` (23505 on `uq_supplier_name_active` only) |
| A5 | pass | `purchasing-suppliers.e2e-spec.ts:108` |
| A6 | pass | `purchasing-orders.e2e-spec.ts:97` (Soda before Jim Beam → request order, `line_no` 1, 2) · `purchase-order.typeorm-repository.ts` `insertLines` (`lineNo: index + 1`) |
| A7 | pass | `purchasing-suppliers.e2e-spec.ts:152` (cases 1–2) · `purchasing-orders.e2e-spec.ts:154` (cases 3–8 on POST and PATCH; row counts and list unchanged) |
| A8 | pass | `purchasing-orders.e2e-spec.ts:222` (pages `[C,B]` → `[A]`, `status=sent`, counts equal on all calls, unknown cursor 400) |
| A9 | pass | `purchasing-orders.e2e-spec.ts:259` |
| A10 | pass | `purchasing-orders.e2e-spec.ts:319` (exact 6-line message = P-9 example order, repeat send same message + `sentAt`, cancelled 409, no-contact/no-note form) |
| A11 | pass | `purchasing-orders.e2e-spec.ts:375` |
| A12 | pass | `purchasing-orders.e2e-spec.ts:402` |
| A13 | pass | `purchasing-suppliers.e2e-spec.ts:179` · `purchasing-orders.e2e-spec.ts:429` |
| A14 | pass | `purchasing-orders.e2e-spec.ts:467` (10 rounds) · `:492` (held `FOR UPDATE` → send 409) |
| T1 | pass | every §6 row has a test asserting the body / DB state, not only the status; failure cases present (A7, A9, A10–A13) |
| T2 | pass | lock = first `test(BRIEF-091): acceptance (red)` = `75cab08` (`Approved-by: Field (e2e-change)`); `git diff 75cab08 719a806` on the 5 locked files: empty; no `.skip` / `.only` / `xit`; red output in handoff *Acceptance lock* |
| P1 | pass | protected paths in the diff: `docs/schema.sql` (= §9 exact diff), `docs/erd.html` (purchasing cards only, `gen_erd.py`), `docs/api/openapi.json` (regenerated), `stock-schema` + `updated-at-trigger` (P-13 a/b in lock), `iam-guard:181,186` + `iam-staff:419` (P-13 c, `48457b9` `Approved-by: Field (e2e-change)`), brief (`7ae2900` `Field (session)`), DR-049 (`4f8e817` `Field (decision)`), `docs/features/purchasing/**` (seed + *Slices* row ① only) — each has an *Owner approvals* row |
| P2 | pass | runtime code ↔ `runproof` · schema/contract ↔ `guard` · no screen files ↔ UI none |
| P3 | pass | outside the code map, each disclosed: `purchase-order.types.ts` (Builder's choice), DR-049, handoff, `iam-guard` / `iam-staff` (Rev 4) |
| F: MIG-1 | pass | additive; `down` exact reverse, FK dropped before `supplier` (`PurchasingCore.ts` `down`); up → down → up in `purchasing-schema.e2e-spec.ts:75`, `stock-schema`, `updated-at-trigger` AC-5 and run proof |
| F: MIG-2 | pass | no backfill; existing item keeps `NULL` (`purchasing-schema.e2e-spec.ts:106-110`) |
| F: MIG-3 | pass | P-1 note carried into handoff *Disclosures* ("run `migration:run` ops task before redeploying `api`") |
| F: MIG-4 | n/a | no existing column changes type |
| F: TX-1 | pass | supplier: unique index decides (A4); PO create duplicate accepted (P-7) |
| F: TX-2 | pass | `lockById` `pessimistic_write`, row only (`purchase-order.typeorm-repository.ts` `lockById`); status checked after the lock in `update`, `markSentInTx`, `unsend`, `cancel`; A14 deterministic test |
| F: TX-3 | pass | 23505 rethrown at once in `supplier.typeorm-repository.ts` `saveNamed`; translated in `supplier.service.ts` outside the private `@Transactional` methods |
| F: TX-4 | pass | `send` loads venue + caller before `markSentInTx` (`purchase-order.service.ts:71-76`); log after commit |
| F: TX-5 | pass | repeat send → same message + `sentAt` (A10); unsend draft no-op (A11); archive twice same body (A5) |
| F: SEC-1 | pass | every route `@RequirePermissions('purchasing:manage')`; A13; `route-permissions` e2e in the green suite |
| F: SEC-2 | pass | ids via `requireUuid`; records loaded by id, single venue |
| F: SEC-5 | pass | `po.sent` logs `{ poId, supplierId }` only (`purchase-order.service.ts` `logSentIfTransitioned`; run proof log line) |
| R1 | fail | finding #1 (NEST-11). Other `[review]` rules checked on the diff: NEST-02/03 ports + `useClass`, NEST-44 limits, NEST-46 sub-routes, NEST-50 `save()` (line delete = P-7), NEST-52, NEST-53 batched reads, NEST-55, NEST-56 entities, NEST-71 (5 injections), CORE-01 (casts only in unit specs, same pattern as 104 on `main`) — pass |
| D1 | pass | `design.md` *Slices* ① `built — BRIEF-091`; P1 + DR-049 lock rode in seed |
| D2 | pass | gates with exits, run proof, Builder's choices inside bounds, disclosures, *Owner approvals* complete |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-11 (public service method = pipeline of named calls, no inline `if`, no inline object construction) · CORE-02 (no invented fallback) | Must fix | `app/backend/src/modules/purchasing/application/purchase-order.service.ts:48-49`, `:76` | `list` computes `nextCursor` with an inline ternary plus `?? null` and returns an inline object; `send` returns an inline object → move each into a private builder below the public method (e.g. `buildListView(page, items, counts)` with a `nextCursorOf(page)` helper that reads the last row only when `hasMore`, no `?? null`; `buildSendView(sent, context)`). Behaviour unchanged; the existing unit and e2e tests stay green. |
| 2 | R1 | NEST-11 · Field's decision (in session, 2026-12-11 16:46: "add to fix round 1") | Must fix (was Suggest) | `purchase-order.service.ts` `create`, `update` | `this.assembleOrder({ order: saved.order, … })` builds its argument inline. Merged BRIEF-090 `getOrderable` uses the same form, so on its own this did not block; Field moved it into fix round 1. → a private builder (e.g. `buildSavedView(saved, supplier, itemsById)`, ≤ 3 params, NEST-19) builds the `assembleOrder` input; behaviour unchanged. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | A PATCH that changes only the lines does not touch the `purchase_order` row (TypeORM skips an unchanged save), so `updatedAt` stays at the previous edit. Nothing reads it today; a stale-edit check in slice ⑤ would miss line-only edits. (Also the executor's open pre-handoff Suggest.) | `purchase-order.typeorm-repository.ts` `replaceAndSave` | fix now · accept · add to `docs/rules/audit.md` |
| 2 | `risk` | The main checkout has uncommitted edits to `docs/schema.sql` and `docs/erd.html` from another planning session (BRIEF-092 draft). Both files also change in this branch. Whichever lands second regenerates the ERD with `gen_erd.py` after merging, never hand-merges it. | main checkout `git status` | accept (note for the BRIEF-092 planner) |
| 3 | `taste` | CI run `48756418740` on S was not opened from this session (no GitHub access here); `pr-review` checks `ci` on H. | handoff *Work commit* line | — |

## FIX
#1 [R1] `PurchaseOrderService.list` and `send` are pipelines of named calls: no inline ternary, no `?? null`, no inline return object — `nextCursor` and both response objects come from private builders below the methods; behaviour and tests unchanged.
#2 [R1] `PurchaseOrderService.create` and `update` pass no inline object to `assembleOrder`: a private builder below the methods builds it (≤ 3 params); behaviour and tests unchanged.

## Next
▶️ **Next → Antigravity** · model standard · effort high — fix round 1 (as the brief): two NEST-11 refactors in `purchase-order.service.ts`, reproduce-then-pass = the rule check on the diff + unit/e2e green.
```text
fix BRIEF-091 — audit round 1
```

## Re-audit — 2026-12-11 · `3af66f6` · round 1
Auditor: Cowork (separate tool)
Scope: findings #1–#2 + the diff `719a806..3af66f6` (one file, `purchase-order.service.ts`, +33 / −5) only (`docs/rules/audit.md` §4). Handoff *Fix round 1* records reproduce → fix → gates + run proof per item.

| # | Result | Evidence |
|---|---|---|
| 1 | **fail (partly fixed)** | NEST-11 part fixed: `list` and `send` now end in `buildListView` / `buildSendView` (`purchase-order.service.ts:50`, `:77`). CORE-02 part still open: `nextCursorOf` returns `null` when `hasMore` is true but no last row exists (`:117` `if (!last) return null;`). That state cannot happen (`hasMore` = `rows.length > limit`, `limit ≥ 1`); answering it with `null` is the same invented fallback as the old `?? null`, and would silently turn a bug into "last page". The file's own convention throws on impossible states (`requireMappedSupplier`, `assembleLine`, `formatSentMessage`). |
| 2 | pass | `create` / `update` → `buildSavedView(saved, supplier, itemsById)` (3 params, `:121-127`); no inline argument object left in public methods |

No new issue in the fix diff beyond #1's remainder.

**Recommendation:** CHANGES REQUIRED (one line).

## FIX — round 2
#1 [R1 · CORE-02] `nextCursorOf` has no `null` fallback for an impossible state: when `hasMore` is true and the last row is missing it throws (e.g. `throw new Error('page.hasMore without a last row')`), the same as the other impossible-state checks in the file; behaviour and tests unchanged.

▶️ **Next → Antigravity** · model strongest · effort high — fix round 2 (one row up, workflow §4): one line in `nextCursorOf`.
```text
fix BRIEF-091 — audit round 2
```

## Re-audit — 2026-12-11 · `a3be267` · round 2
Auditor: Cowork (separate tool)
Scope: finding #1 remainder + the diff `3af66f6..a3be267` (one line, `purchase-order.service.ts:117`) only (`docs/rules/audit.md` §4). Handoff *Fix round 2* records reproduce → fix → gates + run proof.

| # | Result | Evidence |
|---|---|---|
| 1 | pass | `nextCursorOf` now throws on the impossible `hasMore` without a last row (`purchase-order.service.ts:117`), matching the file's other impossible-state checks; no fallback left. NEST-11 part passed in round 1. |

No new issue in the fix diff. Open for Field (unchanged, *Outside the checklist* #1): line-only PATCH keeps `updatedAt` — fix later · accept · add to `docs/rules/audit.md`.

**Recommendation:** PASS.

▶️ **Next → Antigravity** · model standard · effort low — ship: commit this report + final handoff = H, push, open the PR.
```text
ship BRIEF-091
```

