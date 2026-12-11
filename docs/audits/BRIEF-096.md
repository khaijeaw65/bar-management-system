# Audit — BRIEF-096 Stock count: count blind, see the difference, confirm the correction (stock slice ⑤)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 — Cowork planned the brief (Rev 1–3); it did not build or fix code; implementer is Claude Code |
| **Brief revision** | 3 · **Audited S** `fb41b0d` · **Lock commit** `6220d0e` |
| **Flags** | concurrency/tx (hard) → TX-1 … TX-6 |
| **Recommendation** | CHANGES REQUIRED (1 Must fix — NEST-44, one line) |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | `stock-count.e2e-spec.ts` AC 1 (no `systemQty` / `quantityOnHand` in the JSON, name order, one row, `counted_by`) · run proof PUT |
| A2 | pass | AC 2 (changed · null kept · removed; same id) · `stock-count.typeorm-repository.ts:53-64` delete + insert (P-1) |
| A3 | pass | AC 3 (C · archived · unknown · duplicate · `-1` · 501) · `PutStockCountSchema` max + duplicate refine · `FIND_UNCOUNTABLE_SQL` |
| A4 | pass | AC 4 (null → draft → variance) · `stock-count.service.ts:222-227` |
| A5 | pass | AC 5 · `LOCK_COUNTS_SQL` advisory lock taken first in `putDraftLocked` |
| A6 | pass | AC 6 · `count-math.ts` `differenceValue` BigInt, half away from zero, no `-0.00` · run proof variance `-20.000 / "-20.00"` |
| A7 | pass | AC 7 × 4 (replay · two at once · blank 400 / none 404 · archived 400 + still draft) · `submitLocked` replay before `freezeSystemQty` |
| A8 | pass | AC 8 · `findEditable` 409 before the line checks (`025335a`) |
| A9 | pass | AC 9 × 2 (880 / 480 · `Promise.all([order, confirm])` → 930) · run proof on-hand `980.000` |
| A10 | pass | AC 10 × 3 (replay after `average_cost = 3` same body · two at once one set · draft 409 / unknown 404) · `toResultResponse` from row snapshots |
| A11 | pass | AC 11 (K1 60 · K2 met · K3 100 · K4 60 · K5 met, no K5 row, K4 settled with `cleared_at` set) · `count-math.ts:44-51` = P-5 formula · `count-math.spec.ts` |
| A12 | pass | AC 12 (availability + `stock.low` Gin only) · `confirm` → `notifyStockChanged` after the transaction returns |
| A13 | pass | AC 13 |
| A14 | pass | AC 14 · `lockCountable` drops archived / C lines before settle and rows |
| A15 | pass | AC 15 × 2 (−60 → loss `-40.000`, on-hand 300, `missing "100.000"` · +30 → `-100.000`) · `container-open.service.ts` `lossToWrite` + `lossAfterCount` |
| A16 | pass | AC 16 (list row `unmetQty "60.000"`, `unaccountedValue "120.00"`, `flagged`, `opens 0`; detail lists the override) · `stock-loss.sql.ts` `count_unmet` CTE · `LOSS_COUNT_OVERRIDES_SQL` |
| A17 | pass | AC 17 (Staff 403 × 4) · `@RequirePermissions('inventory:manage')` on each route |
| T1 | pass | every §6 row has a test asserting the outcome (rows, on-hand, override columns, events), not only status codes; failure cases present |
| T2 | pass | lock `6220d0e` = first `test(BRIEF-096): acceptance (red)`; one file; red on 404 assertions with every setup call asserting 2xx (L-003); `git diff 6220d0e fb41b0d -- stock-count.e2e-spec.ts` empty; no `.skip` / `.only`; CI `lock` success |
| P1 | pass | protected in `main...S`: `docs/api/openapi.json` (§9 unlock, regenerated, `openapi:check` 0) · `docs/briefs/BRIEF-096-…md` seed packaging only (`ca285ec`, Rev 3 unchanged after) · `docs/features/stock/design.md` *Slices* ⑤ status only (executor status row, §11 Step 6). No other protected path. |
| P2 | pass | runtime code ↔ `runproof` (done) · no schema / migration / screen files |
| P3 | pass | outside §4, all disclosed with a reason: `stock-loss.repository.port.ts` + `stock-loss.typeorm-repository.ts` (P-9 detail, brief-check gap) · `stock-count.rows.ts`, `stock-count.mapper.ts` (file split, Builder's choice inside `inventory/`) · `container-open.service.spec.ts` fake |
| F: TX-1 | pass | concurrent PUT / submit / confirm serialise on the advisory lock (P-3), then the count row `pessimistic_write`; AC 5, 7, 10 run them at once |
| F: TX-2 | pass | `system_qty` frozen from the locked on-hand (`freezeSystemQty` after `lockItemsOf`); settle read + set-based UPDATE under the item locks; count rows by delta through `applyStockMoves`; status by `save()` after the locks |
| F: TX-3 | pass | no constraint error caught anywhere in the diff |
| F: TX-4 | pass | `confirm` (public) → `confirmLocked` `@Transactional` → `notifyStockChanged` after return; replay returns `NO_CHANGE`; no external call inside |
| F: TX-5 | pass | submit replays the stored variance; confirm replays from ledger snapshots (AC 10 after a cost change); PUT is a full replace |
| F: TX-6 | pass | handoff *Callers affected*: `applyStockMoves`, availability service + both port fakes, `ContainerOpenService.writeLoss`, `StockLossReport`, sink — full e2e 59 / 440 green on `025335a`, CI `checks` green on S (run 48793773973) |
| U1 · U2 | n/a | UI none |
| R1 | fail | finding #1 (NEST-44). Other `[review]` rules on the diff: CORE-01 no type cheats · CORE-03 outcome assertions · CORE-07 none skipped · NEST-02 ports + `useClass` · NEST-42 money as strings (`SignedMoneySchema`) · NEST-50 line delete + insert = P-1 · NEST-55 · NEST-71 `StockCountService` 5 injections, controller methods ≤ 15 lines |
| D1 | pass | `design.md` *Slices* ⑤ → `built — BRIEF-096`; L2 / L3 enforced (settle at count, L3 clear through `applyStockMoves`). Design P2 / P3 wording for the GET route and the claim formula is Cowork's to fold (brief P-2 / P-5). |
| D2 | pass | gates with exits on `025335a`, isolated e2e DB / Redis, lock red output, pre-handoff review (6 Suggest, dispositions), brief-check gap disclosed, Builder's choices, run proof verbatim, *Questions the brief did not answer*, disclosures; *Work commit* + CI run appended uncommitted |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-44 (every list query has a limit) | Must fix | `app/backend/src/modules/inventory/infrastructure/persistence/stock-count.typeorm-repository.ts:82-92` `findCountedLines` | Current: `this.lines().find({ where: { countId, countedQty: Not(IsNull()) }, order: { inventoryItemId: 'ASC' } })` has no limit (the other count reads use `LIMIT ${STOCK_COUNT_MAX_LINES}`). → Updated: add `take: STOCK_COUNT_MAX_LINES` (from `@bar/contracts`; a count holds at most 500 lines by P-1, so no behaviour changes). Proof: a unit or e2e assertion that the query is bounded is not needed — the reproduce step is the rule check on the diff; re-run backend lint · typecheck · unit and the `stock-count` e2e. |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | `submitted_at` / `confirmed_at` = `now()` (transaction start), as P-4 / P-5 say literally — not `statement_timestamp()` after the lock like BRIEF-094 P-2. A confirm queued on the count lock carries a time from before its wait; P-9 windows the loss report by `confirmed_at`, so a confirm seconds around a day cut-off can land in the earlier day. Disclosed by the builder (review #1.1). | `stock-count.typeorm-repository.ts` `dbNow` · `DB_NOW_SQL` | accept (seconds, report only) · or switch `DB_NOW_SQL` to `statement_timestamp()` in this fix round (Field's OK makes it a P-4 / P-5 edit) |
| 2 | `risk` | `GET /inventory/counts/current` reads the header and the lines in two statements without the count lock; a submit or confirm committing between them can return one mixed read. Read-only; a draft read never includes a system qty. Disclosed (review #1.3). | `stock-count.service.ts:51-54, 222-227` | accept |
| 3 | `taste` | `?? ''` sentinels in test code: the spec fake stores a blank line as `''` (`stock-count.service.spec.ts:64, 110`) and the e2e `onHand` returns `''` with no row (`stock-count.e2e-spec.ts:718`) — CORE-02 pattern, test-only; the next assertion fails either way. Same as BRIEF-094 audit #1. | as listed | — (part of the open test-double decision) |
| 4 | `risk` | e2e still shares infra across worktrees unless the builder isolates it by hand (done here: `bar_test_096` + Redis 6382). | handoff *Gates* | per-worktree test DB / Redis chore · or accept |

CI on S (run 48793773973): `lock` success · `checks` success · `ci` success.

## FIX
1. NEST-44 — `stock-count.typeorm-repository.ts` `findCountedLines`: add `take: STOCK_COUNT_MAX_LINES`.
2. (Only if Field says so for Outside #1) `DB_NOW_SQL` → `statement_timestamp()`.

Re-run: backend lint · typecheck · unit, `stock-count` + `stock-open` + `stock-loss-adjust` e2e (isolated DB / Redis), `openapi:check`. Record the fix round in the handoff (commit, gates, exits).

## Next
▶️ **Next → kj (Claude Code)** · strongest · high (fix round 1 as the brief)
```
fix BRIEF-096 — audit round 1
```

## Re-audit — 2026-12-11 · `f666d03` · round 2
Auditor: Cowork (separate tool; assigned by brief header)

Scope: finding #1 and the fix diff `fb41b0d..f666d03` (one file, +3 lines). Code that passed round 1 is not re-opened.

| Row | Result | Evidence |
|---|---|---|
| R1 (finding #1, NEST-44) | pass | `stock-count.typeorm-repository.ts:84-89` `findCountedLines` now has `take: STOCK_COUNT_MAX_LINES` (imported from `@bar/contracts`); ordering unchanged; the cap equals the P-1 draft cap, so no real count is cut. Handoff *Fix round 1*: reproduced (no `take`) → fixed → backend lint · typecheck · unit 501/501, `stock-count` + `stock-open` + `stock-loss-adjust` e2e 44/44 on the isolated DB / Redis, `openapi:check` 0, all exit 0. |
| T2 | pass | the fix touches no locked file; lock `6220d0e` unchanged |
| P1 · P3 | pass | the fix diff is one file already in the §4 code map row (`stock-count.typeorm-repository.ts`) |
| D2 | pass | fix round appended with implementer, CI link, reproduce → fix → proof, gates with exits, *Found, not fixed* none; FIX #2 correctly left undone (conditional on Field, not given) |

Outside the checklist #1 (`now()` at transaction start) stays open for Field: no answer given, so P-4 / P-5 stand as written. #2–#4 unchanged.

CI on the new S (run 48795307380): `lock` success · `checks` running at re-audit time — `pr-review` checks `ci` green on H.

**Recommendation: PASS**

### Next
▶️ **Next → kj (Claude Code)** · standard · low — PASS: commit this report unchanged with the handoff (H), push, open the PR.
```
ship BRIEF-096
```
