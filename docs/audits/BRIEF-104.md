# Audit — BRIEF-104 Purchasing: list receipts, mark them paid, cancel a wrong one (purchasing slice ③)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`; Implementer = kj (Antigravity)) · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `24340fe` · **Lock commit** `853e366` |
| **Flags** | concurrency/tx (TX-1…TX-6) |
| **Recommendation** | PASS (after fix round 2, `6a9b108`) |

## Rows
Read from the main checkout (on docs branch `docs/field-kit-sync-c67eb27`) by ref `origin/main...24340fe`; the brief branch was not checked out or merged.

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `purchasing-receipts-admin.e2e-spec.ts` AC 1 (5 receipts, Bangkok-midnight filter, paid filters, cursor pages, counts `{5,2,1}`) · run proof list |
| A2 | pass | AC 2 (×5 400) · `ReceiptListQuerySchema` `superRefine` (`purchasing.ts:304-311`) |
| A3 | pass | AC 3 · run proof mark-paid |
| A4 | pass | AC 4 (700.000 / 0.9993, Lime 0.000 / 0.0500 kept, negative `purchase` rows `receipt_cancel`, `cancelled_by`, PO `sent` with `sent_at` kept, restock unchanged) · run proof |
| A5 | pass | AC 5 (−16300.000, average kept, `ลีโอขวด` out_of_stock) |
| A6 | pass | AC 6 |
| A7 | pass | AC 7 |
| A8 | pass | AC 8a, 8b (one reversal, one log per receipt; concurrent mark-paid / cancel never 500) |
| A9 | pass | AC 9 (10 rounds, exact quantities) |
| A10 | pass | AC 10 · `route-permissions` |
| T1 | pass | assertions on bodies and DB rows; failure cases present |
| T2 | pass | lock = first `test(BRIEF-104): acceptance (red)` = `853e366`; red 11/11 on assertions; net post-lock diff = one fixture column (`requested_by` → `created_by`, `7f9c715`, `Approved-by: Field (e2e-change)`, *Owner approvals* row) — weakens nothing; no `.skip` / `.only` |
| P1 | pass | protected paths: `docs/api/openapi.json` (regenerated), brief (seed), `design.md` *Slices* ③ only, the locked spec (`7f9c715` trailer + row) |
| P2 | pass | runtime ↔ runproof · contract ↔ guard · no screens |
| P3 | pass | outside the code map, each disclosed: 6 spec fakes / fixtures (*Callers affected*), `docs/lessons.md` (L-004) |
| F: TX-1 | pass | receipt `FOR UPDATE` decides repeat cancel / mark-paid (`receipt-canceller.service.ts` `applyCancelUnderLocks`; `receipt-admin.service.ts` `markPaidTx`); PO lock serialises cancel vs receive of the same PO |
| F: TX-2 | pass | lock order PO → receipt → items (`receipt-canceller.service.ts` `cancel` → `applyCancelUnderLocks`); later-receipt check under the item locks, in SQL against the row's own time, excludes itself, `>=` (`receipt.sql.ts:36-46`); average from the locked rows before `applyStockMoves` (`stock-receive.service.ts` `reverseLines`); AC 9 |
| F: TX-3 | n/a | no constraint error caught in these paths |
| F: TX-4 | pass | signing, log and notify after the transaction (`receipt-admin.service.ts` `cancel`, `publishCancelSideEffects`) |
| F: TX-5 | pass | repeat cancel → stored body, `replayed` suppresses log / notify; repeat mark-paid → nothing written |
| F: TX-6 | pass | widened `IReceiptView`, `IStockLedgerRepository`, `IReceiptRepository` fakes updated; 72-file e2e run on `b387075`, purchasing / stock suites re-run on `fdd2897`; CI re-runs on push |
| R1 | fail | findings #1 (CORE-02), #2 (CORE-04). Checked: NEST-11 public methods of `ReceiptAdminService`, `ReceiptCanceller`, `StockReceiveService`; NEST-44 (limit + 1, cursor); NEST-46 sub-routes; NEST-50 `save()`; NEST-53 page lines in one query; NEST-55; NEST-70; NEST-71 (5 / 3 / 3) |
| D1 | pass | `design.md` *Slices* ③ `built — BRIEF-104`; I-1 still enforced (reversal only through `StockReceiveService`) |
| D2 | pass | gates with exits, lock red, run proof, Builder's choices inside bounds, owner approval row |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | CORE-02 (no invented fallbacks) | Must fix | `app/backend/src/modules/purchasing/application/receipt-admin.service.ts:119` | `hasMore ? (items.at(-1)?.receipt.id ?? null) : null` answers an impossible state (`hasMore` with no last item) with `null`, which would silently turn a bug into "last page" — the same pattern fixed in BRIEF-091 round 2 → read the last item only when `hasMore`, and throw on the impossible state (e.g. `throw new Error('page.hasMore without a last receipt')`), as `purchase-order.service.ts` `nextCursorOf` does. |
| 2 | R1 | CORE-04 (no dead code) | Must fix | `app/backend/src/modules/inventory/application/stock-receive.service.ts:122` | `row.deltaQuantity.startsWith('-') ? … : …` — `purchaseRowsFor` returns `delta > 0` rows only (`stock-ledger.typeorm-repository.ts` `MoreThan('0')`), so the negative branch never runs → always prefix `-` (or negate with the decimal helper); unit test unchanged. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | `attachPageLines` maps a receipt with no lines to `[]` (`?? []`); a receipt always has ≥ 1 line, so a throw would match finding #1's rule. Left as a note because ① `purchase-order.service.ts` `assemblePage` merged with the same form. | `receipt-admin.service.ts` `attachPageLines` | — |
| 2 | `taste` | Date filters wrap `received_at` in `AT TIME ZONE … ::date`, so no index serves them; fine at bar scale. | `receipt.sql.ts` `buildReceiptListSql` | — |

## FIX
#1 [R1 · CORE-02] `ReceiptAdminService.buildListPage` computes `nextCursor` without a `?? null` fallback: `null` only when `hasMore` is false; when `hasMore` is true and no last item exists it throws; behaviour and tests unchanged.
#2 [R1 · CORE-04] `StockReceiveService.buildReversalEntries` has no branch for an already-negative delta: `purchaseRowsFor` returns positive rows only, so every reversal entry is the negated delta; behaviour and tests unchanged.

## Next
▶️ **Next → Antigravity** · model standard · effort high — fix round 1 (as the brief): two one-line fixes: `receipt-admin.service.ts:119`, `stock-receive.service.ts:122`.
```text
fix BRIEF-104 — audit round 1
```

## Re-audit — 2026-12-12 · `fcbaa41` · round 1
Auditor: Cowork (separate tool)
Scope: findings #1–#2, the fix diff `24340fe..fcbaa41` (`receipt-admin.service.ts`, `stock-receive.service.ts` + spec, handoff) and the fix round's own proof (`docs/rules/audit.md` §4).

| # | Result | Evidence |
|---|---|---|
| 1 | pass | `nextCursorOf(items, hasMore)`: `null` only when `!hasMore`, throws on `hasMore` without a last item; reproduce-then-pass in `receipt-admin.service.spec.ts` (`emptyHasMore` case) |
| 2 | pass | `deltaQuantity: \`-${row.deltaQuantity}\`` — the dead branch is gone; `stock-receive.service.spec.ts` 5/5 |
| 3 (new, fix-round proof) | **fail** | The re-run §7 proof records `GET /api/inventory/items?q=RC` → `averageCost: "1.6815"`. Brief §7 expects `'0.9993'` (P-14), the round-0 proof showed `0.9993`, and the fix touched this reversal path. The handoff does not explain the difference. `?q=RC` is a case-insensitive substring search, so the line may show another item with "rc" in its name (the dev DB also holds BRIEF-102 / BRIEF-106 proof data); the locked AC 4 e2e (0.9993) passing on `bar_test_104` points that way, but the proof as written contradicts the brief. |
| D2 | **fail** | Fix round 1 has no `- Implementer: … · CI run: …` line (template; BRIEF-091 fix rounds `:146`, `:153`); `check-audit.sh` reads it at H. |

## FIX — round 2
#3 [A4 · brief §7 *Expected* row "item"] The handoff's fix-round proof shows the proof item's own average after cancel: read it by id (`GET /api/inventory/items` filtered to the created `$ITEM`, or `SELECT quantity_on_hand, average_cost FROM inventory_item WHERE id = '<ITEM>'`) and record `700.000` / `0.9993`; if the value is not `0.9993`, report the full row and the item's ledger rows instead of a pass.
#4 [D2] Fix round 1 in the handoff carries `- Implementer: kj (Antigravity) · CI run: <url>`.

▶️ **Next → Antigravity** · model strongest · effort high — fix round 2 (one row up, workflow §4): re-run one proof line by item id + one handoff line; no code change expected.
```text
fix BRIEF-104 — audit round 2
```

## Re-audit — 2026-12-12 · `6a9b108` · round 2
Auditor: Cowork (separate tool)
Scope: findings #3–#4 and the diff `fcbaa41..6a9b108` (handoff only, no code) (`docs/rules/audit.md` §4).

| # | Result | Evidence |
|---|---|---|
| 3 | pass | Root cause stated: the round-1 proof script used `unitsPerPurchase "8400"` and `openingUnitCost "0.9993"` instead of §7's `"12"` / `"1.0000"`. Checked by hand: qty base 2 × 8400 × 700 = 11 760 000, unit cost 17040 / 11 760 000 → 0.0014, average after receive (700 × 0.9993 + 11 760 000 × 0.0014) / 11 760 700 → 0.0015, inverse (11 760 700 × 0.0015 − 11 760 000 × 0.0014) / 700 = 1.6815 — the recorded value follows from those inputs, so the code is consistent. Re-run with the §7 fixture, read by id: `700.000` / `0.9993` (API and SQL, handoff `:84-85`). |
| 4 | pass | Both fix rounds carry `- Implementer: kj (Antigravity) · CI run: …`; `check-audit.sh` reported passing by the executor. |

No new issue in the diff.

**Recommendation:** PASS.

▶️ **Next → Antigravity** · model standard · effort low — ship: commit this report + final handoff = H, push, open the PR.
```text
ship BRIEF-104
```

