# Audit — BRIEF-109 Checkout takes the booking deposit off the bill, and the event night report (events slices E⑦ + E⑧)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `8ee3d4a` · **Lock commit** `078e4df` |
| **Flags** | money → SEC-1…6 · TX-1…6 (owner-accepted oversize: E⑦ money + E⑧ none) |
| **Recommendation** | PASS |

Read by ref from the main checkout (on docs branch `docs/field-kit-sync-c67eb27`; `origin/main` @ `8d60034` is an ancestor of the brief branch). Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A16 | pass | handoff *AC check*: each AC → named cases in `checkout-deposit.e2e-spec.ts` (22) / `event-report.e2e-spec.ts` (6), full e2e 76 files / 576 green; run proof: deposit ฿600 + bill ฿720 → 2 completed parts (600 / 120), deposit `applied`; bill ฿360 → 400 without `refund`, 201 with `amount 240.00`, `payment_refund 240.00 cash`; report 200 with all weeks `before_first_sale` and null deltas; P-8 log lines ids + amounts only |
| T1 | pass | outcome assertions on `payment`, `payment_order`, `payment_refund`, `reservation_payment`, `audit_log`, `used_slip`, verifier call count (AC 7); 4 races × 3 fresh visits (AC 10); replay (AC 15); pinned risk (AC 16) |
| T2 | pass | lock `078e4df` = first `test(BRIEF-109): acceptance (red)` in `git log origin/main..S`, 2 new spec files only; red output on assertions (26 / 28; AC 11 and AC 16 true before the build, as disclosed — AC 16 pins on purpose); `git diff 078e4df S -- app/backend/test/` empty; no `.only` / `.skip` / `xit` |
| P1 | pass | protected paths: brief + DR-053 (Ready seed `ee9852c`), `design.md` — only *Code map* rows and *Slices* E⑦ / E⑧ changed (`cc093b3`) |
| P2 | pass | runtime ↔ `runproof` · contracts / error codes ↔ `guard` P-1 · no schema, no migration, no permission change |
| P3 | pass | outside §4, disclosed with reasons: `payment-draft.ts`, `present-payment.ts` `rejectSlipMismatch` (NEST-70 headroom, moved unchanged), `deposit-checkout.types.ts`, `event-report.types.ts` (NEST-18), `http-exception.types.ts` (`EventReportUnavailableData`, P-1) |
| F: SEC-1 | pass | checkout stays `payments:create` (P-5, refund rides on it); report `@RequirePermissions('event:manage')` (`events.controller.ts:105-106`), Staff 403 (AC 14) |
| F: SEC-2 | pass | `reservationPaymentId` only compared with the deposit locked for this visit (`deposit-checkout.ts` `verifyShownDeposit`); guest refused when a paid deposit exists (`usableDeposit`, AC 9); guest `notifyTransfer` refuses the held part (`customer-payment.service.ts`, AC 7); refund `created_by` / `updated_by` from CLS `'userId'`, never the body |
| F: SEC-4 | pass | change computed on the server, the cashier's `refund.amount` only proves the screen is current → 409 `BILL_CHANGED` (`verifiedChange`, AC 3); deposit amount and status from the locked row only; part amounts `R` / `D` / `R − D` in satang; `slip_trans_ref` never copied; D ≥ R skips PromptPay checks (AC 3 fourth leg) |
| F: SEC-5 | pass | `payment.deposit_applied` / `deposit_released` log ids and amounts only; refund note not logged |
| F: SEC-3 · SEC-6 | n/a | no token or origin change |
| F: TX-1 · TX-5 | pass | AC 10: checkout × checkout, slip × cancel, mark-paid × expiry, part-1 cancel × expiry — each 3× on fresh visits, never a mixed pair; AC 15 replay = same attempt, 1 refund, 1 audit row |
| F: TX-2 | pass | checkout: visit → `reservation_payment` (`FOR UPDATE OF rp`, never `reservation`) → venue `FOR SHARE` (`payment.service.ts` `insertAttempt` / `insertWithDeposit`); part actions: unlocked read + part-1 refusal → `lockAttemptParts` (`ORDER BY part_no DESC FOR UPDATE`, `payment.typeorm-repository.ts:31`) → deposit `lockById` → `used_slip` (`deposit-checkout.ts` `lockPair` / `toPair`, `completeFromSlip`); no path locks `visit` / `payment` after `reservation_payment` |
| F: TX-3 | pass | slip rejection audit still in its own `@Transactional` `recordRejection`; `markApplied` 0 rows → 409 rolls the whole transaction back |
| F: TX-4 | pass | EasySlip called in `verifySlip` outside any transaction, after `rejectHeldPart` (`payment.service.ts` verifySlip — AC 7 verifier count 0) |
| F: TX-6 | pass | handoff *Callers affected*: `PaymentService` paths, `PaymentGuard` + visit close, `CustomerPaymentService` get / write / notify, `BillService`, visit detail + frontend fixtures, `CreatePaymentSchema`; payment / slip / today / customer / reports / venue e2e green |
| R1 | pass | NEST-02 (`abstract class IVisitDeposit`, `IEventReportQueries`) · NEST-18/19 (types files) · NEST-50 exception limited to `markApplied` with the WHY comment (`visit-deposit.typeorm-adapter.ts`) · NEST-55 · NEST-70 (`payment.service.ts` moved under the limit) · NEST-71: `DepositCheckout` 4 injections, `PaymentService` +1 as P-6 pre-decided · CORE-04 dead `lockById` removed in `443e36d` |
| D1 | pass | design *Slices* E⑦ E⑧ "Built — BRIEF-109 (audit pending)" + *Code map*; I-2 shown by AC 11 (deposit part counted once, `reservation_payment` adds nothing) |
| D2 | pass | gates with exits + baseline (74 / 548) + the one host-load reset re-run alone (disclosed), CI baseline link, lock story, run proof, Builder's choices inside their bounds, two unanswered questions answered conservatively |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | One unexplained red during step 5: AC 14's draft leg returned 404 once in a 3-file run; not reproduced in 4 later runs nor the full gate. Possibly another spec's cleanup racing the event row. | handoff *Disclosures* · `event-report.e2e-spec.ts` AC 14 | check CI on the pushed tip before `ship`; if it recurs, a defect brief on e2e isolation |
| 2 | `taste` | Build steps 3 and 4 landed in one commit (`96355e8`) — disclosed; splitting would have needed throwaway code. | handoff *Disclosures* | accept |
| 3 | `taste` | The adapter casts raw enum text with `as PaymentMethod` / `as VisitDepositStatus` — same pattern as `payment.typeorm-repository.ts:171`, not a CORE-01 ban; a parse would be stricter (review Suggest, left open). | `visit-deposit.typeorm-adapter.ts` `toRecord` | note for the BACKLOG ownership work |
| 4 | `risk` | A cash deposit taken on an earlier night counts in tonight's cash total (pinned by AC 11, as briefed); shift cash close must treat it — not specified anywhere yet. | `reports.sql.ts` · `summarizeTodayPayments` | `shift-cash-close` spec |
| 5 | `risk` | Cowork-owned: `design.md` *Contracts P3* wording from DR-053 *Locks*, and the *As-is* section (E①–E⑧ built). | `design.md` P3, *As-is* | docs branch after merge |

## Next
▶️ **Next → Claude Code** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-109
```

## Re-audit — 2026-12-12 · `f692339` · round 1 (CI `decisions` check)
Auditor: Cowork (separate tool). Scope: only the commits after the audited S `8ee3d4a` — no code change, so no code row is re-opened.
| Row | Result | Evidence |
|---|---|---|
| P1 | pass | `6f37b71` touches only `docs/decisions/DR-053-deposit-part-held-until-rest-paid.md` (+1 line `**Committed:** …` under the Decision block, Decision text unchanged) with trailer `Approved-by: Field (decision)` — Field OK'd the exact diff in session (2026-12-12 11:29, relayed by the executor) |
| D2 | pass | `f692339` handoff *Owner approvals* gains the `6f37b71` row (trailer, change, cause: CI run 48899405514 red on `8ee3d4a`) |
| T2 | pass | `git diff 8ee3d4a f692339` = 2 doc files only; tests and lock unchanged |
Outside the checklist: `risk` — planner seed commits that bring a new DR must carry `Approved-by: Field (decision)` (lesson for Cowork; logged with `/lesson`). CI green on `f692339` not seen from this session — `ship` checks it (`ci-wait.sh`).

**Recommendation:** PASS.
