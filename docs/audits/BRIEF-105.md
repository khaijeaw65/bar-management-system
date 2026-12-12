# Audit — BRIEF-105 Taking and resolving booking deposits and whole-bar fees (events slice E⑥)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `8131b6b` · **Lock commit** `633b4ea` |
| **Flags** | money → SEC-1…6 · TX-1…6 · INT-1, INT-3, INT-5 |
| **Recommendation** | PASS |

Read by ref from the main checkout (on docs branch `docs/field-kit-sync-c67eb27`; `main` is an ancestor of the brief branch). Implementer tool: Antigravity — not the auditing tool.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A12 | pass | handoff *AC check*: each AC → a named case in `reservation-payments.e2e-spec.ts` (12/12) + unit specs; run proof: confirm 600.00 → QR equals `promptPayPayload('0812345678','mobile','600.00')` → cash record (`confirmed_via cash`) → cancel → forfeit; 2 `UPDATE` audit rows with method / notes |
| T1 | pass | outcome assertions on rows, audit `changed_fields`, `used_slip`, payloads; races sorted; failure cases AC 2, 4, 5, 6, 10, 12 |
| T2 | pass | lock `633b4ea` = first `test(BRIEF-105): acceptance (red)`, test files only: the new spec + the §9 two-field line in `reservations.e2e-spec.ts` (e2e-change trailer); red output assertions; net diff since lock = one line (`created_at` → `changed_at` in the spec's `auditRowsFor`) in `ec04c8c` with `Approved-by: Field (e2e-change)` + *Owner approvals* row; no `.skip` / `.only` |
| P1 | pass | protected paths: brief (seed `344a057`), `design.md` (*Slices* E⑥ + *Code map*, `806b13c`), the two locked-test edits above, handoff |
| P2 | pass | runtime ↔ `runproof` · contracts / module exports ↔ `guard` · no schema |
| P3 | pass | outside §4, disclosed: `reservation-slip-errors.ts` (named by P-6), `reservation-slip-completer.ts` (NEST-71 split), `reservation-payment-fields.ts`, `reservation-payment.types.ts` (NEST-18/19), `reservations.controller.ts` (OpenAPI text) |
| F: SEC-1 | pass | deposit routes `reservation:write` (both scopes — Field), fee + refund / forfeit `event:manage`; AC 8, 10 |
| F: SEC-2 | pass | row loaded by (reservation, kind) under lock; `resolved_by` from `@CurrentUser().sub`, never the body |
| F: SEC-4 | pass | amount read from the stored row; slip compared in satang (`reservation-slip-completer.ts` `verifySlipMatches`); QR rebuilt every call from the current PromptPay inside one transaction (`reservation-payment.service.ts:49-52`), AC 1 PromptPay change; refund method only in the audit row, `method` column unchanged (AC 9); overpay recorded (`slipAmount`, AC 3) |
| F: SEC-5 | pass | logs ids + kind; REJECT rows carry reason / ref / amount only; fake PromptPay number in fixtures |
| F: SEC-3 · SEC-6 | n/a | no token or origin change |
| F: TX-1 · TX-5 | pass | AC 6: deposit × deposit (×3), bill × deposit, slip × record, record × record, two refs on one deposit, refund × refund — each one winner; `used_slip` PK backstop |
| F: TX-2 | pass | completer locks reservation → payment row → `spend` (`reservation-slip-completer.ts:complete`); QR / record / refund / forfeit `@Transactional` with the same order |
| F: TX-3 | pass | rejections audited in a separate `@Transactional` `recordRejection` (`reservation-slip.service.ts:103-112`); `verify()` itself not transactional |
| F: TX-4 · INT-5 | pass | EasySlip called in `verify()` before `complete()` (`reservation-slip.service.ts:68`) |
| F: TX-6 | pass | handoff *Callers affected*: `PaymentModule` exports, `Reservation` fee fields, `ISlipLedger` new owner type; full e2e 72 / 536 green |
| F: INT-1 · INT-3 | pass | the existing EasySlip adapter (timeout) reused; provider errors mapped by the events copy of `providerRejection`; late verified slips audited (`AUDITED_SLIP_REJECTION_CODES` includes `RESERVATION_NOT_OPEN`, `INVALID_STATE_TRANSITION`) |
| R1 | pass | pre-handoff review fixed CORE-01 (no casts), CORE-02 (no `?? ''`), CORE-04, NEST-11; NEST-02, NEST-18/19, NEST-50, NEST-55, NEST-71 (service / completer split) |
| D1 | pass | design *Slices* E⑥ + *Code map*; INV-06 now holds across bills and reservation payments (AC 4, 6) |
| D2 | pass | gates with exits (one overlap flake re-run in isolation, disclosed), CI baseline link, lock story, run proof, Builder's choices in bounds |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Gates after the review-fix commit `0c04c6d` re-ran lint / typecheck / unit / OpenAPI and a targeted e2e subset (4 files), not the full e2e. The fix touched only the events module; CI on the pushed tip will run the full suite. | handoff *Gates* | check CI is green on `8131b6b` before `ship` |
| 2 | `taste` | The success audit row and the slip `REJECT` row share `changed_fields` names with bills (`transRef`, `amount` / `slipAmount`) — consistent, but P&L (expenses F③) should read `reservation_payment.status`, not these rows. | `reservation-slip-errors.ts` | note for F③ |
| 3 | `risk` | Cowork-owned: `events-reservations/design.md` *As-is* (E①–E⑥ built) and the E⑦ brief must lock the reservation row before the `reservation_payment` row (P-3). | `design.md:15` | docs branch after merge · E⑦ brief Pre-decided |

## Next
▶️ **Next → Antigravity** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-105
```
