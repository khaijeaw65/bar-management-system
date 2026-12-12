# Audit — BRIEF-098 Purchasing: receive a PO or a cash buy, stock and average cost go up (purchasing slice ②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`; Implementer = kj (Antigravity)) · **Date** 2026-12-11 |
| **Brief revision** | 4 · **Audited S** `a934c0e` · **Lock commit** `d4e5641` |
| **Flags** | concurrency/tx (TX-1…TX-6) · external integration (INT-1…INT-5) — owner-accepted oversize |
| **Recommendation** | PASS |

## Rows
Read from the main checkout by ref (`origin/main...a934c0e`); branch not checked out or merged.

| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `purchasing-receipts.e2e-spec.ts:114` — qty 17500.000 / avg 1.0137 (Jim Beam), 3000.000 / 0.0500 (Lime), ledger rows with `unit_cost_snapshot`, `reference_type 'stock_receipt'`, `created_by`; PO `received` + `sent_at` · run proof (real S3) |
| A2 | pass | `purchasing-receipts.e2e-spec.ts:225` |
| A3 | pass | `:264` · `average-cost.spec.ts` |
| A4 | pass | `:289` (`updated_by` = caller, other item untouched) |
| A5 | pass | `:330` (C + expense `isExpense`, 2 ledger rows, `supplierId null`) |
| A6 | pass | `:418` |
| A7 | pass | `:444` (rules 1–12) · `purchasing-receipt-photo.e2e-spec.ts:85` (rule 13) · `purchasing.test.ts` |
| A8 | pass | `:552` |
| A9 | pass | `:581` (a)(b)(c) · photo spec `:156`, `:195` (9(d) cash buy + photo, expense-only 23505 race) · run proof replay |
| A10 | pass | `:651` (one 201 / one 409; PO + cash buy sharing Jim Beam ×10 → both 201, quantity = start + both) |
| A11 | pass | `:730` (`ลีโอขวด` out_of_stock → available; override `status 'open'`, `cleared_at` set) |
| A12 | pass | photo spec `:85` (slot 200, `receipts/<id>/<uuid>.jpg`, tmp removed, 3 invalid keys 400) · run proof real-bucket copy key |
| A13 | pass | `:788` · `route-permissions` |
| T1 | pass | every §6 row asserts bodies and DB state; failure cases present (A7, A8, A9c, A13) |
| T2 | pass | lock = first `test(BRIEF-098): acceptance (red)` = `d4e5641`, pushed and untouched; `git diff d4e5641 a934c0e` on the 2 locked specs: empty; red output 15/15 on assertions; no `.skip` / `.only` |
| P1 | pass | protected paths: `docs/api/openapi.json` (regenerated), brief (`b71017f` seed; `0fcf3f0` `Approved-by: Field (decision)` + `(session)`), DR-050 (`0fcf3f0` `(decision)`), `design.md` *Slices* ② only — each with an *Owner approvals* row; reword of unpushed `dd7ce92` → `0fcf3f0` recorded with Field's session OK, lock untouched |
| P2 | pass | runtime ↔ `runproof` · contract ↔ `guard` · no screens ↔ UI none |
| P3 | pass | outside the code map, each disclosed with reason: 5 spec fakes (`saveAverageCost` / `findLines` port additions), DR-050 |
| F: TX-1 | pass | PO lock + key re-read (`receipt-recorder.service.ts` `record` → `acquireFirstLock` → `findByClientKey`), unique `client_key` → `ReceiptKeyTakenError` (`receipt.typeorm-repository.ts` `insertHeader`) |
| F: TX-2 | pass | items locked before any insert in both paths (cash: `acquireFirstLock`; po: `validatePoTarget` before `insert`) — P-4a deadlock fix; status check after the lock; average from the locked row (`stock-receive.service.ts` `loadLockedMap` before `applyStockMoves`); A10 ×10 rounds |
| F: TX-3 | pass | repository rethrows at once; `ReceiptService.recordWithPhotoCleanup` discards the copy and re-reads by key after rollback (`replayAfterKeyCollision`); photo spec 9(d) |
| F: TX-4 | pass | S3 `head`/`copy` before `record`; `presignRead`, `release`, log, notify after (`receipt.service.ts` `createNew`, `finalizeCommitted`) |
| F: TX-5 | pass | replay before attach and after lock; replay body = stored receipt, `photoUrl` re-signed (P-12); A9, run proof |
| F: TX-6 | pass | callers named in handoff *Callers affected*; the 9 named e2e suites green in the full 64-file run; CI re-runs e2e on S |
| F: INT-1 | pass | S3 failure in `attach` throws before any DB write; SDK default retries accepted in P-13 |
| F: INT-2 | n/a | no callback / webhook |
| F: INT-3 | pass | unknown errors → global filter 500 `INTERNAL_ERROR`; validation → 400 `VALIDATION_ERROR` (`receipt-photo.service.ts` `invalid`) |
| F: INT-4 | pass | tmp released after commit; failed discard logs `receipt.photo.orphan` (`removeOrLogOrphan`); tmp lifecycle 1 day |
| F: INT-5 | pass | no S3 call inside `@Transactional` (`ReceiptRecorder` has no storage dependency) |
| R1 | pass | finding #1 is a Suggest. Checked: NEST-02/03 ports, NEST-11 public methods of `ReceiptService`, `ReceiptRecorder`, `StockReceiveService`, NEST-50/51 (`saveAverageCost`, restock find + save), NEST-52, NEST-55, NEST-70, NEST-71 (4 / 5 / 3 injections), CORE-01 (no casts left after the pre-handoff fix), CORE-02 (catches log) |
| D1 | pass | `design.md` *Slices* ② `built — BRIEF-098`; no invariant changed (I-1 still enforced: purchasing writes stock only via `StockReceiveService`) |
| D2 | pass | gates with exits, lock red output, run proof with real bucket, Builder's choices inside bounds, DR-050 disclosed |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | R1 | NEST-11 | Suggest | `app/backend/src/modules/purchasing/application/receipt-photo.service.ts` `createUploadUrl`, `attach` | Both public methods build their return object inline. They mirror `MenuPhotoService` as brief P-13 asked, and that precedent is merged, so this does not block; a private `buildUploadUrl(upload)` / `buildAttached(key, tmpKey)` would match the rule text. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | The replay-match rule (same source + same PO / supplier) is written twice: `ReceiptRecorder.buildReplayResult` and `ReceiptService.assertReplayMatches`. One shared domain function would keep them from drifting in slice ③. | `receipt-recorder.service.ts`, `receipt.service.ts` | — |
| 2 | `taste` | The full 64-file `test:e2e` ran on `b7ad242`; after the pre-handoff fix (`70ad848`, one runtime line in `receipt.service.ts` + specs) only the 6 purchasing / route / openapi specs were rerun. CI re-runs the full suite on push; `pr-review` checks `ci` on H. | handoff *Gates* | — |
| 3 | `taste` | `docs/features/purchasing/requirements.md` *Briefs* row ("② BRIEF-098 Ready") is a planner edit still uncommitted in the main checkout; Cowork updates it to "built" after merge. | main checkout | — |

## Next
▶️ **Next → Antigravity** · model standard · effort low — ship: commit this report + final handoff = H, push, open the PR.
```text
ship BRIEF-098
```
